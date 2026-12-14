/* QA #492 Stage 4 — the sandbox trades in the 30-game-day economy simulation (sim.ts, docs/server/ECONOMY_SIM.md "Sandbox play").
   On top of sim.ts's hunters and miners, characters who play the sandbox systems through the server's own commands:
     · crafters (smith, tailor, carpenter) take the hour's work order at a keeper of their craft (counter order take), buy what a
       shop sells (hides, pine, straps, tools), get their ore from the miners through delivery contracts on the board (contract post /
       collect), smelt it at a forge and make the pieces at an anvil or a bench with the real crafting (craft make, the world's own
       timed attempts), hand the order in (counter order fill: the keeper's purse pays, a reward item comes), and sell what is left:
       on a vendor they hire in a house of their own (architect deed, house place, vendor place / stock / give / collect) or to a shop;
     · miners deliver ore to those contracts, and haul the rest to the town that pays best for ore (regional trade in what players gather);
     · hunters post hunts on their town's board and take up and claim each other's (contract take / claim, kills counted as the
       server counts a weapon kill), set bounties on the outlaw, buy arms and armour from the crafters' vendors, and sell the rare
       decorations they find to collectors through the secure trade window (trade open / add / gold / accept);
     · an outlaw (a murderer: five long-term counts) hunts and banks like a hunter, and a bounty hunter brings them down while a bounty
       stands on their head (the world's own death: full loot, the bounty paid to the bank as a parcel);
     · regional traders look for a shop-to-shop route (buy where a good is cheap, sell where it is dear) on the live prices, trade it if
       one pays, and else make one small probe trade a game day on the least bad route (so the no-loop rule of SBX-5 is tested in play);
     · collectors buy rares and rare dyes, from hunters by trade and from vendors, and trade rares among themselves.
   Every hour the books are checked as sim.ts checks them, plus: the clerks' and the vendors' gold (escrow) against the journal's holders;
   no item id held in two places at once (packs, banks, worn, remains, vendors, parcels); every rare a player ever held is still held by
   someone; and the quantities of ore, iron bars and work orders that exist equal what the journal says was made minus what was used up.
   SHORTCUTS beyond sim.ts's (each marked SHORTCUT below): crafters start as veterans (skills set to their craft's level) with a stake
   journaled as a starter purse, as do traders and collectors; the outlaw's murders happened before the run (counts set on the law);
   a vendor's wage clock runs on world time (vendorPulse reads Date.now: the sim moves its clock by the step's world seconds); the
   gateway's write is immediate (a record a command touched is written at once: contractsSaved / vendorsSaved / housesWritten). */
import COL = require('../../../shared/collision');
import HS = require('../../../shared/housing');
import TT = require('../../../shared/towntrade');   // trade goods: the trader's routes
import { goldOf, goldIn, type Entry } from '../../../server/src/world/ledger';
import { HOLDER as CHOLDER } from '../../../server/src/world/contracts';
import { holder as vholder } from '../../../server/src/world/vendors';
import type { Actor } from '../../../server/src/world/world';
import type { Bot, Counter } from './sim';

export const SANDBOX = {
  crafters: (bots: number) => Math.max(3, Math.round(bots / 5)), traders: 2, collectors: 2, outlaws: (bots: number) => bots >= 10 ? 1 : 0,
  crafts: ['smith', 'tailor', 'smith', 'carpenter', 'tailor', 'smith'],       // the crafters' crafts, in turn
  skill: [600, 750, 900],         // SHORTCUT: veteran crafters' craft skill (tenths), in turn, with mining 600 for a smith's smelting
  stake: { crafter: 40000, trader: 5000, collector: 40000 },   // SHORTCUT: a starting purse, journaled as the 'starter' row (a crafter's buys a cottage and a vendor)
  ore: { qty: 40, reward: 100, open: 1 },   /* an ore delivery a smith posts (a miner's backpack carries about 50 ore): 2.5 gold an ore (a shop pays
                                                about 1.6); one open at a time, because the bank merges what it keeps into one stack and a stack is
                                                withdrawn whole (online and offline): three parcels of ore (144 kg) could never be lifted out again */
  oreLow: 450,                    // a smith posts a delivery when its ore and bars are worth fewer than this much ore
  hunt: { chance: .3, min: 5, max: 12, perKill: 40, worth: 10000 },   // a hunter worth `worth` posts a hunt a game day with `chance`
  bounty: { min: 1000, max: 4000, worth: 15000 },
  rare: { min: 1500, max: 6000 }, // what a collector pays a hunter for a rare decoration (a player's price, seeded)
  vendor: { wage: 600, top: 300, collect: 2500, markdown: .9, reward: { dye: 450, tub: 1800, ingot: 18, hide: 12, log: 9, tool: 60, kit: 90 } },
  trader: { every: 1800, travel: 240 },
  slack: 1.35,                    // materials bought for a batch: the pieces times this (failed attempts use some up)
  orderTries: 4,                  // an order is put by when its pieces made reach this many times its need (an exceptional order never comes)
};
const HUNTABLE = ['orc', 'lizardman', 'gargoyle', 'troll'];   // the board's hunts (SF.CONTRACT.HUNT) that sim.ts's grounds hold
const TOOLS: Record<string, string> = { smith: 'tongs', tailor: 'sewkit', carpenter: 'knife' };
const STATION: Record<string, string> = { smith: 'anvil', tailor: 'bench', carpenter: 'bench' };

type Rng = { next: () => number; int: (lo: number, hi: number) => number; pick: <T>(l: T[]) => T };
interface Ctx {
  w: any; L: any; SF: any; R: any; ECO: any; T: any; SIM: any; REALM: string; ROOT: string; o: any; rng: (seed: number) => Rng; bots: Bot[]; keepers: any[]; byTown: Map<string, Counter[]>;
  counters: (town: string, kind: any) => Counter[]; at: (k: any) => Counter; teleport: (a: Actor, x: number, y: number) => void; say: (b: Bot, what: string, why: string | null) => string | null;
  gold: (b: Bot) => number; stock: (b: Bot, def: string, want: number, low: number) => void; sellPrice: (...x: any[]) => number | null; market: any; purses: any;
  addBot: (i: number, br: Rng, kind: Bot['kind'], style: string, skills: any[], town: string | null) => Bot; said: Map<string, any>; log: (l: string) => void; acts: () => any; wall: () => number; DAY: number;
}
const zero = () => ({ ordersTaken: 0, ordersPaid: 0, ordersShelved: 0, orderGold: 0, rewards: 0, crafts: 0, crafted: 0, smelted: 0, surplusSold: 0, surplusGold: 0, stocked: 0,
  vendorSales: 0, vendorGold: 0, vendorWages: 0, houses: 0, vendors: 0, posted: 0, delivered: 0, oreDelivered: 0, huntsPosted: 0, huntsTaken: 0, huntsClaimed: 0, huntGold: 0,
  lapsed: 0, collected: 0, bounties: 0, bountyKills: 0, bountyGold: 0, outlawDeaths: 0, raresFound: 0, raresTraded: 0, rareGold: 0, raresBought: 0, trades: 0, tradeRefused: 0,
  routes: 0, positiveRoutes: 0, plainPositive: 0, cargoTrips: 0, unloaded: 0, traderTrips: 0, traderProbe: 0, traderProfit: 0, oreHauled: 0, refusals: 0 });
type Day = ReturnType<typeof zero>;

export class Sandbox {
  private c: Ctx; private W: any; private SF: any; private wk: any;
  private mine = new Set<Bot>(); private outlaws: Bot[] = []; private crafters: Bot[] = []; private traders: Bot[] = []; private collectors: Bot[] = [];
  private d: Day = zero(); private t: Day = zero();
  private orders = new Map<string, { tier: string; pay: number; listCost: number; spent: number; made: number; need: number; taken: number; reward?: string; rewardValue?: number }>();
  private tiers: Record<string, { n: number; pay: number; listCost: number; spent: number; rewardValue: number; made: number; need: number }> = {};
  private surplus: Record<string, { n: number; gold: number; listCost: number }> = {};
  private routesLog: { day: number; best: number; def: string; from: string; to: string; realized: number | null }[] = [];
  private oreTowns: Record<string, number> = {};
  private raresHeld = new Set<string>();
  private track = ['ore', 'ironbar', 'work_order']; private net: Record<string, number> = {}; private start: Record<string, number> | null = null; private seen = 0;
  private refusals: Record<string, number> = {};
  private mask: any;

  constructor(c: Ctx) {
    this.c = c; this.W = c.w; this.SF = c.SF; this.wk = c.SF.WORK; this.mask = this.W.housingMask;
    const o = c.o, SF = this.SF; let i = o.bots;
    const nC = o.crafters ?? SANDBOX.crafters(o.bots), nT = o.traders ?? SANDBOX.traders, nK = o.collectors ?? SANDBOX.collectors, nO = o.outlaws ?? SANDBOX.outlaws(o.bots);
    const stake = (b: Bot, n: number, packShare = 0) => {   // SHORTCUT: a stake, journaled as a starting purse
      const p = Math.round(n * packShare); if (p) SF.addItem(b.a.ch.pack, SF.newItem('gold', p), { kg: 1e9 }); if (n - p) SF.addItem(b.a.ch.bank, SF.newItem('gold', n - p));
      this.W.inventoryChanged(b.a, false); c.L.character(b.id, { realm: c.REALM, op: 'starter', category: 'starter', gold: n, moves: { [b.id]: n }, detail: { sim: 'stake' } });
    };
    const perCraft: Record<string, number> = {};
    for (let n = 0; n < nC; n++, i++) {
      const craft = SANDBOX.crafts[n % SANDBOX.crafts.length], kth = perCraft[craft] = (perCraft[craft] ?? -1) + 1, C = this.wk.CRAFTS[craft], plan = this.craftTown(craft);
      const b = c.addBot(i, c.rng(o.seed * 1000 + i + 1), 'crafter', craft, [[C.skill, 50], ['mining', 30], ['armslore', 20]], plan.town);
      for (const [k, v] of [[C.skill, SANDBOX.skill[kth % SANDBOX.skill.length]], ['mining', craft === 'smith' ? 600 : 0]] as [string, number][]) if (v) b.a.ch.skills[k] = Object.assign({}, b.a.ch.skills[k], { v });   // SHORTCUT: a veteran
      stake(b, SANDBOX.stake.crafter); this.W.setHouseAway(b.id, 0);
      b.st = { role: 'crafter', craft, plan, order: null, shelved: new Set<string>(), skip: -1, house: null, stand: null, vendor: null, vendorDay: -1, oreWait: 0 };
      this.mine.add(b); this.crafters.push(b);
    }
    for (let n = 0; n < nT; n++, i++) {
      const b = c.addBot(i, c.rng(o.seed * 1000 + i + 1), 'trader', 'trader', [['armslore', 50], ['tactics', 30], ['healing', 20]], 'abeerdoom');
      stake(b, SANDBOX.stake.trader, .4); b.st = { role: 'trader', next: 0, probeDay: -1 }; this.mine.add(b); this.traders.push(b);
    }
    for (let n = 0; n < nK; n++, i++) {
      const b = c.addBot(i, c.rng(o.seed * 1000 + i + 1), 'collector', 'collector', [['armslore', 50], ['tactics', 30], ['healing', 20]], 'abeerdoom');
      stake(b, SANDBOX.stake.collector, .5); b.st = { role: 'collector', next: 0, swapDay: -1 }; this.mine.add(b); this.collectors.push(b);
    }
    for (let n = 0; n < nO; n++, i++) {   // an outlaw hunts and banks like a warrior; it is a murderer (SHORTCUT: its counts are set)
      const b = c.addBot(i, c.rng(o.seed * 1000 + i + 1), 'hunter', 'warrior', [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], 'quay');
      b.red = true; b.ground = 0; this.outlaws.push(b); this.redden(b);
    }
  }
  owns(b: Bot) { return this.mine.has(b); }
  options() { return { crafters: this.crafters.length, traders: this.traders.length, collectors: this.collectors.length, outlaws: this.outlaws.length }; }

  /* ---------- helpers ---------- */
  private why(what: string, r: string | null) { if (r) { const k = what + ': ' + r.replace(/[0-9][0-9,.]*/g, '#'); this.refusals[k] = (this.refusals[k] || 0) + 1; this.d.refusals++; } return r; }
  private commit(id: string) {   // SHORTCUT: the gateway writes at once what a command touched
    const W = this.W; W.contractsOf(this.c.REALM).pack(id); W.contractsSaved(id); W.vendorsOf(this.c.REALM).pack(id); W.vendorsSaved(id);
    const hs = W.houseWrites(id); if (hs.length) W.housesWritten(hs);
  }
  private cmd(b: Bot, what: string, f: () => string | null) { const r = f(); this.commit(b.id); return this.why(what, r); }
  private bankOf(town: string) { return this.c.counters(town, 'bank')[0] || this.c.counters('quay', 'bank')[0]; }
  private toBank(b: Bot, town = b.town) { const k = this.bankOf(town); this.c.teleport(b.a, k.x, k.y); return k; }
  private allOf(ch: any): any[] { const out: any[] = []; const walk = (l: any[]) => { for (const it of l || []) if (it) { out.push(it); if (it.items) walk(it.items); } };
    walk(ch.pack.items); walk(ch.bank.items); walk(Object.values(ch.equip || {}).filter(Boolean)); return out; }
  private withdrawAll(b: Bot) {   // the bank's gold into the pack (withdrawn whole, when it can be carried)
    const k = this.toBank(b), st = b.a.ch.bank.items.find((i: any) => i.id === 'gold'); if (st) this.why('withdraw', this.c.w.counter(b.id, { op: 'withdraw', at: k.k.nid, item: st.sid })); this.commit(b.id);
  }
  private bankGold(b: Bot, keep = 3000) {   // what is over `keep` back into the bank (split, then deposit)
    const SF = this.SF, ch = b.a.ch, extra = SF.count(ch.pack, 'gold') - keep; if (extra <= 0) return; const k = this.toBank(b);
    const st = ch.pack.items.find((i: any) => i.id === 'gold'); if (!st) return; const before = new Set(ch.pack.items);
    if (st.qty > extra && this.why('split gold', this.c.w.item(b.id, { op: 'split', item: st.sid, qty: extra }))) return;
    const part = st.qty === extra ? st : ch.pack.items.find((i: any) => i.id === 'gold' && !before.has(i) && i.qty === extra) || st;
    this.why('bank gold', this.c.w.counter(b.id, { op: 'deposit', at: k.k.nid, item: part.sid })); this.commit(b.id);
  }
  private worth(b: Bot) { return goldOf(this.SF, b.a.ch); }
  private redden(b: Bot) { this.W.lawOf(this.c.REALM).adopt(b.id, this.W.now, { flag: 0, counts: [3600, 3600, 3600, 3600, 3600] }); }   // five long-term counts, an hour old
  private beside(kind: string, x: number, y: number) {   // a spot to stand at a station tile
    const T = this.c.T; for (const [dx, dy] of [[0, 1.3], [1.3, 0], [0, -1.3], [-1.3, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = x + .5 + dx, py = y + .5 + dy; if (COL.canStand(T.world, px, py)) return { x: px, y: py }; }
    return null; void kind;
  }
  /* where a craft is worked: the town with a keeper of the craft and the forge/anvil/bench nearest its bank */
  private craftTown(craft: string) {
    const C = this.wk.CRAFTS[craft], st: [string, number, number][] = this.W.stationsOf(this.c.REALM);
    let best: any = null;
    for (const town of this.c.byTown.keys()) {
      const ks = this.c.counters(town, 'shop').filter(k => C.roles.includes(k.k.post.role)), bank = this.c.counters(town, 'bank')[0]; if (!ks.length || !bank) continue;
      const need = craft === 'smith' ? ['forge', 'anvil'] : [STATION[craft]], spots: Record<string, { x: number; y: number }> = {}; let far = 0;
      for (const kind of need) {
        let nb: any = null, nd = 1e9; for (const [k, x, y] of st) if (k === kind) { const dd = Math.hypot(x - bank.x, y - bank.y); if (dd < nd) { const p = this.beside(k, x, y); if (p) { nd = dd; nb = p; } } }
        if (!nb) { far = 1e9; break; } spots[kind] = nb; far = Math.max(far, nd);
      }
      if (!best || far < best.far) best = { town, far, spots, keepers: ks };
    }
    if (!best) throw new Error('no town works the ' + craft + ' craft');
    return best;
  }
  private houseFor(b: Bot): boolean {   // a deed from the architect, a house standing near the crafter's town, a vendor in it
    const c = this.c, SF = this.SF, W = this.W, st = b.st, HSP = HS.PLANS as any;
    const arch = c.keepers.filter((k: any) => k.post.role === 'architect').map(c.at)[0]; if (!arch) return false;
    let plan: string | null = null, price = 1e12; for (const pid of Object.keys(HSP)) { const p = HSP[pid]; if (p.later || !SF.ITEMS[HS.deedId(pid)] || HS.vendorsFor(pid) < 1) continue; if (p.price < price) { price = p.price; plan = pid; } }
    if (!plan || this.worth(b) < price + HS.VENDOR.PRICE + 4000) return false;
    this.withdrawAll(b); if (c.gold(b) < price) return false;
    c.teleport(b.a, arch.x, arch.y);
    if (this.cmd(b, 'buy deed', () => c.w.counter(b.id, { op: 'buy', at: arch.k.nid, itemDef: HS.deedId(plan!) }))) return false;
    const deed = b.a.ch.pack.items.find((i: any) => i.id === HS.deedId(plan!)); if (!deed) return false;
    const bank = this.bankOf(b.town), M = this.mask; let placed: any = null;
    /* open land: around the crafter's town, else around the nearest town that has some (Abeerdoom and the Quay keep none near) */
    const banks = c.keepers.filter((k: any) => k.post.kind === 'bank' && k.post.town).map(c.at).sort((p: Counter, q: Counter) => Math.hypot(p.x - bank.x, p.y - bank.y) - Math.hypot(q.x - bank.x, q.y - bank.y));
    for (const bk of banks) for (let r = 24; r < 260 && !placed; r += 7) for (let k = 0; k < 24 && !placed; k++) {
      const ang = k / 24 * Math.PI * 2, x = Math.round(bk.x + Math.cos(ang) * r), y = Math.round(bk.y + Math.sin(ang) * r);
      if (!(x > 2 && y > 2 && x < M.W - 30 && y < M.H - 30) || !HS.canPlace({ W: M.W, H: M.H, mask: M.mask, houses: [] }, plan, x, y, 'S').ok) continue;
      const rs = HS.rects(plan, x, y, 'S'), door = HS.doorOf(plan, x, y, 'S'); if (!door || !COL.canStand(c.T.world, door.x + .5, door.y + 1.2)) continue;
      c.teleport(b.a, door.x + .5, door.y + 1.2); b.a.peaceAt = W.now - 60;
      const why = this.cmd(b, 'place house', () => W.house(b.id, { op: 'place', deed: deed.sid, x, y, side: 'S' })); if (!why) placed = { x, y, rs }; else if (process.env.SIM_DEBUG) c.log(`  ${b.name} house at ${x},${y}: ${why}`);
    }
    if (!placed) { this.toBank(b); this.why('house', c.w.counter(b.id, { op: 'deposit', at: bank.k.nid, item: deed.sid })); this.commit(b.id); this.bankGold(b); return false; }
    this.d.houses++; st.house = placed;
    /* the vendor: its contract from the architect, placed inside, given gold for its wage */
    c.teleport(b.a, arch.x, arch.y);
    if (this.cmd(b, 'buy vendor contract', () => c.w.counter(b.id, { op: 'buy', at: arch.k.nid, itemDef: HS.VENDOR.CONTRACT }))) return true;
    const vc = b.a.ch.pack.items.find((i: any) => i.id === HS.VENDOR.CONTRACT); if (!vc) return true;
    for (const [dx, dy] of [[2.5, 3.5], [2, 3], [3, 3.5], [2.5, 2.5], [3, 4], [2, 4], [1.5, 3]]) {   // a spot inside (the unit tests' cottage spot first), the owner a step from it
      const vx = placed.x + dx, vy = placed.y + dy; if (!HS.vendorSpotOk(placed.rs, vx, vy)) continue;
      let sx = 0, sy = 0, ok = false; for (const [ox, oy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { sx = vx + ox; sy = vy + oy; if (HS.inside(placed.rs, Math.floor(sx), Math.floor(sy)) && COL.canStand(W.worldOf(c.REALM), sx, sy)) { ok = true; break; } }
      if (!ok) continue;
      c.teleport(b.a, sx, sy);
      const why = this.cmd(b, 'place vendor', () => W.vendor(b.id, { op: 'place', item: vc.sid, x: vx, y: vy }));
      if (!why) {
        const v = W.vendorsOf(c.REALM).live().find((x: any) => x.owner === b.id); st.vendor = v; st.stand = { x: sx, y: sy }; this.d.vendors++;
        if (c.gold(b) < SANDBOX.vendor.wage) { this.withdrawAll(b); c.teleport(b.a, sx, sy); }
        this.cmd(b, 'vendor wage', () => W.vendor(b.id, { op: 'give', at: v.keeper.nid, qty: Math.min(SANDBOX.vendor.wage, c.gold(b)) }));
        break;
      }
      if (process.env.SIM_DEBUG) c.log(`  ${b.name} vendor at ${vx},${vy}: ${why}`);
    }
    if (!st.vendor) { const k = this.toBank(b); this.why('bank vendor contract', c.w.counter(b.id, { op: 'deposit', at: k.k.nid, item: vc.sid })); this.commit(b.id); }
    this.bankGold(b); return true;
  }
  /* the vendor's upkeep, once a game day: collect what it took, top up its wage */
  private vendorCare(b: Bot, day: number) {
    const st = b.st, v = st.vendor; if (!v || v.gone || st.vendorDay === day) return; st.vendorDay = day;
    const W = this.W, c = this.c; c.teleport(b.a, st.stand.x, st.stand.y);
    if (v.gold > SANDBOX.vendor.collect) this.cmd(b, 'vendor collect', () => W.vendor(b.id, { op: 'collect', at: v.keeper.nid, qty: v.gold - SANDBOX.vendor.top }));
    if (v.quit) { this.why('vendor', 'quit'); return; }
    const wage = HS.vendorWage(v.goods); if (v.gold < wage * 3 && c.gold(b) > wage * 3) this.cmd(b, 'vendor wage', () => W.vendor(b.id, { op: 'give', at: v.keeper.nid, qty: wage * 3 }));
  }
  /* put a piece on the vendor at a player's price; true when stocked */
  private onVendor(b: Bot, it: any, price: number) {
    const st = b.st, v = st.vendor; if (!v || v.gone || v.quit || v.goods.length >= HS.VENDOR.GOODS) return false;
    this.c.teleport(b.a, st.stand.x, st.stand.y);
    if (this.cmd(b, 'vendor stock', () => this.W.vendor(b.id, { op: 'stock', at: v.keeper.nid, item: it.sid, price: Math.max(1, Math.round(price)) }))) return false;
    this.d.stocked++; return true;
  }
  private rewardPrice(it: any): number {
    const P = SANDBOX.vendor.reward, id = it.id as string;
    if (id === 'dye_tub') return P.tub; if (id.startsWith(this.SF.DYE.POT)) return P.dye * (it.qty || 1);
    if (/^ingot_/.test(id)) return P.ingot * it.qty; if (/^hide_/.test(id)) return P.hide * it.qty; if (/^log_|^(oak|ash|yew)$/.test(id) || this.SF.ITEMS[id]?.cat === 'timber') return P.log * it.qty;
    if (id === 'repairkit') return P.kit * it.qty; return P.tool;
  }
  /* the inputs a piece's recipe takes and whether a crafter can get them: bought at a shop, or iron bars smelted from contracted ore */
  private inputs(rid: string) { const r = this.SF.RECIPE[rid], ch = { pack: { items: [], ver: 0 }, bank: { items: [] }, equip: {}, skills: {} }; return (this.SF.craftPlan(ch, ch.pack, r, r.defMat || null, r.defSec || null).lines || []).map((l: any) => ({ id: l.id as string, qty: l.qty as number })); }
  private shopFor(town: string, def: string) {   // the home town's shop, else the nearest town's that sells it (a trip, as a player would make)
    const sells = (k: Counter) => (this.c.ECO.shops[k.k.post.role] || []).includes(def);
    for (const t of [town, 'abeerdoom', 'quay', ...this.c.byTown.keys()]) { const k = this.c.counters(t, 'shop').find(sells); if (k) return k; } return null; }
  /* as sim.ts stock(): at most what the shelf holds and 100 at a time (ECONOMY.maxBuy), one at a time for a piece */
  private buy(b: Bot, k: Counter, def: string, n: number) {
    const c = this.c; c.teleport(b.a, k.x, k.y); const one = !this.SF.ITEMS[def].stack;
    for (let i = 0; n > 0 && i < 12; i++) {
      const row = (c.market.view(k.k.post) as any[]).find(r => r.itemDef === def), q = one ? 1 : Math.min(n, 100, Math.max(1, row ? row.have ?? 0 : 0));
      if (this.cmd(b, 'buy ' + def, () => c.w.counter(b.id, { op: 'buy', at: k.k.nid, itemDef: def, qty: q }))) return; n -= q;
    }
  }
  private gettable(b: Bot, rid: string) { return this.inputs(rid).every((l: any) => l.id === 'ironbar' ? b.st.craft === 'smith' : !!this.shopFor(b.town, l.id)); }
  private fillable(b: Bot, o: any) { return !!o && o.m === null && o.lines.every((l: any) => this.gettable(b, l.i)); }
  private listCost(o: any) {   // the order's materials at the shops' list prices (ore for a bar: 3 at the ore's list price)
    let g = 0; const P = this.c.ECO.prices; for (const l of o.lines) for (const x of this.inputs(l.i)) g += o.q * x.qty * (x.id === 'ironbar' ? 3 * (P.ore || 0) : (P[x.id] || 0)); return g; }
  private tierOf(o: any) { return (o.k === 'l' ? 'large' : 'small') + (o.x ? '+exceptional' : '') + (o.m ? '+' + o.m : ''); }

  /* ---------- the crafter ---------- */
  private crafter(b: Bot, day: number) {
    const c = this.c, W = this.W, SF = this.SF, WK = this.wk, st = b.st, ch = b.a.ch;
    if (b.a.craft) { b.busy = W.now + 4; return; }
    if (SF.count(ch.pack, 'gold') > 6000) this.bankGold(b);   // gold weighs: a crafter's pack carries ore, bars and hides
    if (SF.containerKg(ch.pack) > SF.EQ.capFor(ch).kg * .6) this.sellSurplus(b, null);   // and what it made for nobody goes to the vendor or a shop
    if (process.env.SIM_DEBUG) c.log(`  ${b.name} ${st.craft} acts: tool ${SF.count(ch.pack, TOOLS[st.craft])}, gold ${c.gold(b)}, order ${!!ch.pack.items.find((i: any) => i.id === 'work_order')}`);
    if (!SF.count(ch.pack, TOOLS[st.craft]) && !this.allOf(ch).some((i: any) => i.id === TOOLS[st.craft])) { const k = this.shopFor(b.town, TOOLS[st.craft]); if (k) this.buy(b, k, TOOLS[st.craft], 1); if (!SF.count(ch.pack, TOOLS[st.craft])) { b.busy = W.now + 600; return; } }
    this.parcels(b);
    if (!st.house && day >= 1 && !st.noHouse) { if (!this.houseFor(b)) st.noHouse = this.worth(b) > 100000; }
    this.vendorCare(b, day);
    let ord = ch.pack.items.find((i: any) => i.id === 'work_order' && WK.read(i) && !st.shelved.has(i.sid));
    if (!ord) {
      const slot = WK.slot(W.wallNow()); if (st.skip === slot) { this.sellSurplus(b, null); b.busy = W.now + 300; return; }
      const k = st.plan.keepers[0]; c.teleport(b.a, k.x, k.y);
      const offer = WK.offer(b.id, st.craft, SF.sv(ch, WK.CRAFTS[st.craft].skill), W.wallNow());
      if (process.env.SIM_DEBUG) c.log(`  ${b.name} ${st.craft} offer ${offer ? offer.name + ' m=' + offer.m + ' lines ' + offer.lines.map((l: any) => l.i + ':' + this.inputs(l.i).map((x: any) => x.id + (this.shopFor(b.town, x.id) ? '' : '(none)')).join('+')).join(',') : null}`);
      if (!this.fillable(b, offer)) { st.skip = slot; this.d.ordersShelved += 0; b.busy = W.now + 60; return; }
      if (this.cmd(b, 'order take', () => c.w.counter(b.id, { op: 'order', at: k.k.nid, act: 'take' }))) { st.skip = slot; b.busy = W.now + 60; return; }
      ord = ch.pack.items.find((i: any) => i.id === 'work_order' && WK.read(i) && !st.shelved.has(i.sid) && !this.orders.has(i.sid));
      if (!ord) { st.skip = slot; return; }
      const o = WK.read(ord); this.d.ordersTaken++;
      this.orders.set(ord.sid, { tier: this.tierOf(o), pay: o.pay, listCost: this.listCost(o), spent: 0, made: 0, need: WK.need(o), taken: day });
      st.skip = slot;
    }
    const o = WK.read(ord), rec = this.orders.get(ord.sid)!;
    if (rec && rec.made >= rec.need * SANDBOX.orderTries) {   // never comes right (exceptional luck): put by in the bank, never thrown away
      const k = this.toBank(b); if (!this.cmd(b, 'shelve order', () => c.w.counter(b.id, { op: 'deposit', at: k.k.nid, item: ord.sid }))) { st.shelved.add(ord.sid); this.d.ordersShelved++; } b.busy = W.now + 30; return;
    }
    /* what still has to be made, line by line, beyond the fitting pieces in the pack */
    const fit = WK.fitting(o, ch.pack), left = new Map<string, number>(o.lines.map((l: any) => [l.i, o.q - l.h]));
    for (const f of fit) left.set(f.l.i, left.get(f.l.i)! - 1);
    const line = o.lines.find((l: any) => left.get(l.i)! > 0);
    if (!line) {   // hand it in
      for (const k of st.plan.keepers.concat(c.keepers.filter((x: any) => WK.craftOf(x.post.role) === st.craft && x.post.kind === 'shop').map(c.at))) {
        c.teleport(b.a, k.x, k.y); const g0 = goldOf(SF, ch), before = new Set(ch.pack.items);
        if (this.cmd(b, 'order fill', () => c.w.counter(b.id, { op: 'order', at: k.k.nid, act: 'fill', item: ord.sid }))) continue;
        if (ch.pack.items.includes(ord)) continue;   // a short purse: try the next keeper
        const pay = goldOf(SF, ch) - g0, reward = ch.pack.items.find((i: any) => !before.has(i) && i.id !== 'gold');
        this.d.ordersPaid++; this.d.orderGold += pay; if (reward) this.d.rewards++;
        const t = this.tiers[rec.tier] || (this.tiers[rec.tier] = { n: 0, pay: 0, listCost: 0, spent: 0, rewardValue: 0, made: 0, need: 0 });
        t.n++; t.pay += pay; t.listCost += rec.listCost; t.spent += rec.spent; t.made += rec.made; t.need += rec.need;
        if (reward) { const v = this.rewardPrice(reward); t.rewardValue += v; rec.reward = reward.id; rec.rewardValue = v; if (!['tongs', 'sewkit', 'knife'].includes(reward.id) && !/^ingot_|^hide_/.test(reward.id) || true) this.onVendor(b, reward, v); }
        this.orders.delete(ord.sid);
        this.sellSurplus(b, null); b.busy = W.now + 30; return;
      }
      b.busy = W.now + 600; return;   // every keeper's purse short: wait for the refill
    }
    /* materials for a batch of this line */
    const need = this.inputs(line.i), kgEach = need.reduce((g: number, x: any) => g + x.qty * (SF.ITEMS[x.id === 'ironbar' ? 'ore' : x.id]?.kg || 1) * (x.id === 'ironbar' ? 3 : 1), 0) * SANDBOX.slack;
    const free = SF.EQ.capFor(ch).kg - SF.containerKg(ch.pack) + need.reduce((g: number, x: any) => g + SF.count(ch.pack, x.id) * (SF.ITEMS[x.id]?.kg || 0), 0);
    const n = Math.max(1, Math.min(20, left.get(line.i)!, Math.floor(free / Math.max(.1, kgEach))));   // what the pack can carry the inputs for
    for (const x of need) {
      const want = Math.ceil(x.qty * n * SANDBOX.slack), have = SF.count(ch.pack, x.id); if (have >= want) continue;
      if (x.id === 'ironbar') { if (this.smelt(b, want - have)) return; b.busy = W.now + 900; return; }
      const shop = this.shopFor(b.town, x.id); if (!shop) { st.shelved.add(ord.sid); return; }
      const g0 = goldOf(SF, ch); if (c.gold(b) < (c.ECO.prices[x.id] || 1) * (want - have) * 1.6) this.withdrawAll(b);
      this.buy(b, shop, x.id, want - have); if (rec) rec.spent += g0 - goldOf(SF, ch);
      if (SF.count(ch.pack, x.id) < Math.ceil(x.qty * SANDBOX.slack)) { b.busy = W.now + 600; return; }   // the shelves are bare: later
    }
    const spot = st.plan.spots[STATION[st.craft]]; c.teleport(b.a, spot.x, spot.y);
    const g0 = SF.count(ch.pack, line.i);
    if (this.cmd(b, 'craft ' + line.i, () => W.craft(b.id, { op: 'make', rid: line.i, n, mark: false }))) { b.busy = W.now + 300; return; }
    this.d.crafts++; st.making = { rid: line.i, before: g0, ord: ord.sid }; b.busy = W.now + 4;
  }
  /* iron bars at the forge from ore in the pack or the bank; ore from the miners through a delivery contract */
  private smelt(b: Bot, bars: number): boolean {
    const c = this.c, W = this.W, SF = this.SF, ch = b.a.ch, st = b.st, ore = () => SF.count(ch.pack, 'ore');
    if (ore() < 3) { const k = this.toBank(b); for (const it of ch.bank.items.filter((i: any) => i.id === 'ore').slice(0, 3)) this.why('withdraw ore', c.w.counter(b.id, { op: 'withdraw', at: k.k.nid, item: it.sid })); this.commit(b.id); }
    if (ore() < 3) { this.oreContract(b); return false; }
    if (ore() < bars * 3 + SANDBOX.oreLow) this.oreContract(b);
    const spot = st.plan.spots.forge; c.teleport(b.a, spot.x, spot.y);
    const n = Math.min(20, bars, Math.floor(ore() / 3));
    if (this.cmd(b, 'smelt', () => W.craft(b.id, { op: 'make', rid: 'ironbar', n }))) return false;
    this.d.smelted += n; st.making = { rid: 'ironbar', before: 0 }; b.busy = W.now + 4; return true;
  }
  private oreContract(b: Bot) {
    const c = this.c, W = this.W, B = W.contractsOf(c.REALM), st = b.st;
    if (B.contracts().filter((x: any) => x.owner === b.id && x.kind === 'deliver').length >= SANDBOX.ore.open || B.parcels(b.id).length || this.SF.count(b.a.ch.bank, 'ore')) return;
    if (c.gold(b) < SANDBOX.ore.reward * 1.1) this.withdrawAll(b);
    const k = this.toBank(b, st.plan.town);
    if (!this.cmd(b, 'post ore', () => W.contract(b.id, { op: 'post', at: k.k.nid, kind: 'deliver', item: 'ore', qty: SANDBOX.ore.qty, to: st.plan.town, reward: SANDBOX.ore.reward }))) this.d.posted++;
  }
  private parcels(b: Bot) {
    const W = this.W, B = W.contractsOf(this.c.REALM), ps = B.parcels(b.id); if (!ps.length) return;
    const k = this.toBank(b); const g0 = goldOf(this.SF, b.a.ch);
    if (!this.cmd(b, 'collect', () => W.contract(b.id, { op: 'collect', at: k.k.nid }))) {
      if (b.kind === 'crafter') for (const it of b.a.ch.bank.items.filter((i: any) => i.id === 'ore')) this.why('withdraw ore', this.c.w.counter(b.id, { op: 'withdraw', at: k.k.nid, item: it.sid }));   // at once: the bank merges ore into one stack, and a stack too heavy to lift stays there
      this.d.collected += ps.length; for (const p of ps) if (p.why === 'lapsed') this.d.lapsed++; if (p0(ps)) this.d.bountyGold += goldOf(this.SF, b.a.ch) - g0; }
    function p0(l: any[]) { return l.some(p => p.why === 'bounty'); }
  }
  /* what a crafter made beyond its orders: on its vendor a little under the shops' price, else to a shop that buys it */
  private sellSurplus(b: Bot, keep: string | null) {
    const c = this.c, SF = this.SF, ch = b.a.ch, need = new Set<string>();
    for (const it of ch.pack.items) if (it.id === 'work_order') { const o = this.wk.read(it); if (o && !b.st.shelved.has(it.sid)) for (const l of o.lines) if (l.h < o.q) need.add(l.i); }
    for (const it of ch.pack.items.slice()) {
      if (it.origin !== 'crafted' || it.id === keep || it.id === 'ironbar' || (need.has(it.id) && this.fitsAny(ch, it))) continue;
      const list = c.ECO.prices[it.id] || 0, q = this.surplus[it.id] || (this.surplus[it.id] = { n: 0, gold: 0, listCost: 0 });
      const lc = this.inputs(it.id).reduce((g: number, x: any) => g + x.qty * (x.id === 'ironbar' ? 3 * (c.ECO.prices.ore || 0) : (c.ECO.prices[x.id] || 0)), 0);
      if (list && this.onVendor(b, it, list * SANDBOX.vendor.markdown * (it.quality === 'exceptional' ? 1.3 : 1))) { q.n++; q.listCost += lc; continue; }
      const shop = c.counters(b.town, 'shop').find(k => (c.ECO.shops[k.k.post.role] || []).includes(it.id)); if (!shop) continue;
      c.teleport(b.a, shop.x, shop.y); const g0 = goldOf(SF, ch);
      if (!this.cmd(b, 'sell surplus', () => c.w.counter(b.id, { op: 'sell', at: shop.k.nid, item: it.sid }))) { const g = goldOf(SF, ch) - g0; q.n++; q.gold += g; q.listCost += lc; this.d.surplusSold++; this.d.surplusGold += g; }
    }
  }
  private fitsAny(ch: any, it: any) { for (const o0 of ch.pack.items) if (o0.id === 'work_order') { const o = this.wk.read(o0); if (o && o.lines.some((l: any) => l.i === it.id && this.wk.fits(o, l, it))) return true; } return false; }

  /* ---------- the regional trader: a shop-to-shop route on the live prices ---------- */
  private trader(b: Bot, day: number) {
    const c = this.c, SF = this.SF, W = this.W, st = b.st, M = c.market; b.busy = W.now + SANDBOX.trader.every;
    this.unload(b);   // trade goods a short purse left in the pack: to the town that pays best for them now
    let best: any = null;
    const towns = [...c.byTown.keys()].filter(t => t !== 'quay' && c.counters(t, 'shop').length);
    for (const ta of towns) for (const A of c.counters(ta, 'shop')) for (const row of M.view(A.k.post) as any[]) {
      if (!((row.have ?? 0) > 0)) continue; const d = row.itemDef; if (!SF.ITEMS[d]) continue;
      const cargo = TT.isCargo(d);
      for (const tb of towns) { if (tb === ta) continue;
        for (const B of c.counters(tb, 'shop')) { if (!cargo && !(c.ECO.shops[B.k.post.role] || []).includes(d)) continue;   // a trade good: any counter of a town that wants it
          const q = (cargo ? M.cargoEach(B.k.post, d) : null) ?? c.sellPrice(SF, c.ECO, SF.newItem(d, 1), M.sellMul(B.k.post, d), M.townMul(B.k.post, d)); if (q === null) continue;
          this.d.routes++; const m = q - row.price; if (m > 0) { this.d.positiveRoutes++; if (!cargo) this.d.plainPositive++; }
          if (!best || m > best.m) best = { m, d, A, B, ta, tb, price: row.price, have: row.have };
        } }
    }
    if (!best) return;
    const trade = best.m > 0, probe = !trade && st.probeDay !== day; if (!trade && !probe) { this.routesLog.push({ day, best: best.m, def: best.d, from: best.ta, to: best.tb, realized: null }); return; }
    if (probe) st.probeDay = day;
    const stack = !!SF.ITEMS[best.d].stack, cargo = TT.isCargo(best.d);
    let n = trade ? (stack ? Math.min(best.have, 20) : 1) : 1;
    if (cargo && trade) {   // a trade good: what the pack can lift, and no more than still pays at the demand the load will meet
      const room = Math.floor((SF.EQ.capFor(b.a.ch).kg - SF.containerKg(b.a.ch.pack)) / SF.ITEMS[best.d].kg); if (room < 1) return; n = Math.min(n, room);
      while (n > 1 && M.cargoQuote(best.B.k.post, best.d, n).gold - M.cargoQuote(best.B.k.post, best.d, n - 1).gold <= best.price * 1.2) n--;
    }
    if (c.gold(b) < best.price * n) this.withdrawAll(b);
    const g0 = goldOf(SF, b.a.ch); c.teleport(b.a, best.A.x, best.A.y);
    if (this.cmd(b, 'trader buy', () => c.w.counter(b.id, { op: 'buy', at: best.A.k.nid, itemDef: best.d, qty: n }))) return;
    b.busy = W.now + SANDBOX.trader.travel; c.teleport(b.a, best.B.x, best.B.y);
    for (const it of b.a.ch.pack.items.filter((i: any) => i.id === best.d && !i.starter)) this.why('trader sell', c.w.counter(b.id, { op: 'sell', at: best.B.k.nid, item: it.sid, qty: it.qty }));
    if (cargo) for (const B of c.counters(best.tb, 'shop')) { const it = b.a.ch.pack.items.find((i: any) => i.id === best.d && !i.starter); if (!it) break;   // a short purse: on to the next keeper of the town
      if (B !== best.B) { c.teleport(b.a, B.x, B.y); this.why('trader sell', c.w.counter(b.id, { op: 'sell', at: B.k.nid, item: it.sid, qty: it.qty })); } }
    if (cargo) this.d.cargoTrips++;
    const realized = goldOf(SF, b.a.ch) - g0; this.d.traderTrips++; if (probe) this.d.traderProbe++; this.d.traderProfit += realized;
    this.routesLog.push({ day, best: best.m, def: best.d, from: best.ta, to: best.tb, realized });
    /* what was not sold (a short purse) stays in the pack; the next trip sells it with its own good */
    const bk = this.bankOf('abeerdoom'); c.teleport(b.a, bk.x, bk.y);
  }

  /* trade goods still in the pack (a short purse at the last town): sold across the counters of the town that pays most for them now */
  private unload(b: Bot) {
    const c = this.c, M = c.market, SF = this.SF;
    for (const it of b.a.ch.pack.items.filter((i: any) => TT.isCargo(i.id) && !i.starter)) {
      let bt: string | null = null, bp = 0;
      for (const t of [...c.byTown.keys()]) { const k = c.counters(t, 'shop')[0]; const p = k ? M.cargoEach(k.k.post, it.id) : null; if (p !== null && p > bp) { bp = p; bt = t; } }
      if (!bt) continue; const g0 = goldOf(SF, b.a.ch);
      for (const B of c.counters(bt, 'shop')) { if (!b.a.ch.pack.items.includes(it) || !(it.qty > 0)) break; c.teleport(b.a, B.x, B.y); this.why('trader unload', c.w.counter(b.id, { op: 'sell', at: B.k.nid, item: it.sid, qty: it.qty })); }
      const g = goldOf(SF, b.a.ch) - g0; this.d.traderProfit += g; this.d.unloaded += g;
    }
  }

  /* ---------- the collector: rares and rare dyes from vendors; a rare traded on to another collector now and then ---------- */
  private collector(b: Bot, day: number) {
    const c = this.c, W = this.W, SF = this.SF; b.busy = W.now + 1800;
    if (c.gold(b) < 4000) this.withdrawAll(b);
    for (const v of W.vendorsOf(c.REALM).live()) {
      if (v.quit || !v.keeper) continue;
      for (const g of v.goods.slice()) {
        const id = g.it.id; if (!(SF.RARES.is(g.it) || id === 'dye_tub' || id.startsWith(SF.DYE.POT))) continue;
        if (g.price > c.gold(b) * .5) continue;
        const own = c.bots.find(x => x.id === v.owner); if (!own || !own.st || !own.st.stand) continue;
        c.teleport(b.a, own.st.stand.x, own.st.stand.y + .3);
        if (!this.cmd(b, 'vendor buy', () => W.vendor(b.id, { op: 'buy', at: v.keeper.nid, item: g.it.sid, price: g.price }))) { this.d.vendorSales++; this.d.vendorGold += g.price; if (SF.RARES.is(g.it)) this.d.raresBought++;
          const k = this.toBank(b); this.why('bank buy', c.w.counter(b.id, { op: 'deposit', at: k.k.nid, item: g.it.sid })); this.commit(b.id); }
      }
    }
    /* a rare from one collector to the other, at a markup, once a game day */
    if (b.st.swapDay !== day) { b.st.swapDay = day;
      const other = this.collectors.find(x => x !== b && x.online), rare = b.a.ch.bank.items.find((i: any) => SF.RARES.is(i));
      if (other && rare) { const k = this.toBank(b); if (!this.why('withdraw rare', c.w.counter(b.id, { op: 'withdraw', at: k.k.nid, item: rare.sid }))) {
        const it = b.a.ch.pack.items.find((i: any) => i.sid === rare.sid); if (it && !this.tradeFor(b, other, it, c.rng(Math.floor(W.now)).int(SANDBOX.rare.min, SANDBOX.rare.max * 2))) this.why('rebank rare', c.w.counter(b.id, { op: 'deposit', at: k.k.nid, item: it.sid })); } this.commit(b.id); }
    }
  }
  /* the secure trade window: seller offers the item, buyer the gold, both accept the same revision */
  private tradeFor(seller: Bot, buyer: Bot, it: any, price: number): boolean {
    const c = this.c, W = this.W, SF = this.SF;
    if (SF.count(buyer.a.ch.pack, 'gold') < price) { this.withdrawAll(buyer); if (SF.count(buyer.a.ch.pack, 'gold') < price) return false; }
    if (!seller.a.ch.pack.items.includes(it)) return false;
    const vs = [seller.a.viewing, buyer.a.viewing]; seller.a.viewing = true; buyer.a.viewing = true;   // the two have their game windows open
    c.teleport(seller.a, seller.a.s.x, seller.a.s.y); c.teleport(buyer.a, seller.a.s.x + 1, seller.a.s.y);
    if (!COL.canStand(c.T.world, buyer.a.s.x, buyer.a.s.y)) c.teleport(buyer.a, seller.a.s.x, seller.a.s.y + .8);
    W.step();   // one tick: each sees the other
    let ok = false;
    try {
      if (this.why('trade open', W.trade(seller.id, { op: 'open', nid: buyer.a.nid }))) { this.d.tradeRefused++; return false; }
      const id = c.said.get(seller.id)?.id;
      if (this.why('trade add', W.trade(seller.id, { op: 'add', id, item: it.sid })) || this.why('trade gold', W.trade(buyer.id, { op: 'gold', id, gold: price }))) { W.trade(seller.id, { op: 'cancel', id }); this.d.tradeRefused++; return false; }
      for (let k = 0; k < 32; k++) W.step();   // TRADE.settle: an acceptance counts only 1.5 s after the last change
      const rev = c.said.get(seller.id)?.rev;
      if (this.why('trade accept', W.trade(seller.id, { op: 'accept', id, rev })) || this.why('trade accept', W.trade(buyer.id, { op: 'accept', id, rev }))) { W.trade(seller.id, { op: 'cancel', id }); this.d.tradeRefused++; return false; }
      ok = buyer.a.ch.pack.items.some((x: any) => x.sid === it.sid);
      if (ok && buyer.kind === 'collector') { const k = this.toBank(buyer); this.why('bank rare', c.w.counter(buyer.id, { op: 'deposit', at: k.k.nid, item: it.sid })); }   // a rare weighs: into the bank
      if (ok) { this.d.trades++; if (SF.RARES.is(it)) { this.d.raresTraded++; this.d.rareGold += price; } }
      return ok;
    } finally { seller.a.viewing = vs[0]; buyer.a.viewing = vs[1]; this.commit(seller.id); this.commit(buyer.id); }
  }

  /* ---------- hooks from sim.ts ---------- */
  keepLoot(it: any) { return this.SF.RARES.is(it); }   // a player takes a rare decoration off a body
  killed(b: Bot, type: string) {   // the server counts a weapon kill for the hunts taken (world.ts questHappened 'kill'); a mage's spell kill does not count
    if (b.style === 'mage') return; this.W.questHappened(b.a, { type: 'kill', mon: type, practice: null, wskill: b.style === 'archer' ? 'archery' : 'swordsmanship', ranged: b.style === 'archer' });
    for (const it of b.a.ch.pack.items) if (this.SF.RARES.is(it) && !this.raresHeld.has(it.sid)) { this.raresHeld.add(it.sid); this.d.raresFound++; }
  }
  /* a hunter's or miner's town visit, before it sells: contracts, parcels, vendors, rares, and where a miner sells its ore */
  town(b: Bot, day: number) {
    const c = this.c, W = this.W, SF = this.SF, B = W.contractsOf(c.REALM), CT = SF.CONTRACT;
    this.parcels(b);
    if (b.kind === 'miner') {
      if (process.env.SIM_DEBUG) c.log(`  ${b.name} miner in town with ${SF.count(b.a.ch.pack, 'ore')} ore; ore contracts ${B.contracts().filter((x: any) => x.kind === 'deliver' && x.item === 'ore').length}`);
      for (const ct of B.contracts().filter((x: any) => x.kind === 'deliver' && x.item === 'ore' && x.exp > W.wall())) {
        if (SF.count(b.a.ch.pack, 'ore') < ct.qty) break;
        const k = this.toBank(b, ct.to); const g0 = goldOf(SF, b.a.ch);
        if (!this.cmd(b, 'deliver ore', () => W.contract(b.id, { op: 'deliver', at: k.k.nid, id: ct.id }))) { this.d.delivered++; this.d.oreDelivered += ct.qty; void g0; }
      }
      /* the rest goes to the town whose shops pay best for ore (one more trip when it is not home) */
      let best = b.town, bp = -1; for (const t of c.byTown.keys()) for (const k of c.counters(t, 'shop')) if ((c.ECO.shops[k.k.post.role] || []).includes('ore')) {
        const p = c.sellPrice(SF, c.ECO, SF.newItem('ore', 1), c.market.sellMul(k.k.post, 'ore'), c.market.townMul(k.k.post, 'ore')); if (p !== null && p > bp + 1e-9) { bp = p; best = t; } }
      b.sellTown = best; const n = SF.count(b.a.ch.pack, 'ore'); this.oreTowns[best] = (this.oreTowns[best] || 0) + n; if (best !== b.town) { this.d.oreHauled += n; b.busy = W.now + 120; }
      return;
    }
    if (b.red) return;
    /* hunts: claim what is done, take up new ones of what this ground holds, and now and then post one */
    const bank = this.bankOf(b.town), taken: Map<string, number> | undefined = W.contractTaken.get(b.id);
    if (taken) for (const [id, got] of [...taken]) { const ct = B.byId.get(id); if (!ct || ct.gone) { taken.delete(id); continue; } if (got >= ct.n) { const kb = this.toBank(b, ct.town); const g0 = goldOf(SF, b.a.ch);
      if (!this.cmd(b, 'claim hunt', () => W.contract(b.id, { op: 'claim', at: kb.k.nid, id }))) { this.d.huntsClaimed++; this.d.huntGold += goldOf(SF, b.a.ch) - g0; } } }
    const kinds = ['wilds', 'dungeon 1-3', 'deep dungeon'][b.ground] === 'wilds' ? ['orc', 'lizardman'] : b.ground === 1 ? ['gargoyle', 'troll'] : [];
    if (b.style !== 'mage') for (const ct of B.contracts().filter((x: any) => x.kind === 'hunt' && kinds.includes(x.mon) && x.acct !== b.a.accountId && x.exp > W.wall())) {
      if ((W.contractTaken.get(b.id)?.size || 0) >= CT.TAKEN_MAX) break; if (W.contractTaken.get(b.id)?.has(ct.id)) continue;
      const kb = this.toBank(b, ct.town); if (!this.why('take hunt', W.contract(b.id, { op: 'take', at: kb.k.nid, id: ct.id }))) this.d.huntsTaken++;   // taken up at the board it was posted on (a trip)
    }
    if (this.worth(b) >= SANDBOX.hunt.worth && b.st?.huntDay !== day && b.r.next() < SANDBOX.hunt.chance) {
      b.st = Object.assign(b.st || {}, { huntDay: day }); const mon = b.r.pick(HUNTABLE), n = b.r.int(SANDBOX.hunt.min, SANDBOX.hunt.max);
      if (c.gold(b) < n * SANDBOX.hunt.perKill * 1.1) this.withdrawAll(b); this.toBank(b);
      if (!this.cmd(b, 'post hunt', () => W.contract(b.id, { op: 'post', at: bank.k.nid, kind: 'hunt', mon, n, reward: n * SANDBOX.hunt.perKill }))) this.d.huntsPosted++;
    }
    /* a bounty on an outlaw who walks the realm */
    const out = this.outlaws.find(x => !x.a.ghost);
    if (out && this.worth(b) >= SANDBOX.bounty.worth && !B.contracts().some((x: any) => x.kind === 'bounty' && x.target === out.id) && b.r.next() < .25) {
      const reward = b.r.int(SANDBOX.bounty.min, SANDBOX.bounty.max); if (c.gold(b) < reward * 1.1) this.withdrawAll(b); this.toBank(b);
      if (!this.cmd(b, 'post bounty', () => W.contract(b.id, { op: 'post', at: bank.k.nid, kind: 'bounty', target: out.name, reward }))) this.d.bounties++;
    }
    /* arms and armour from a crafter's vendor, once a game day, when it costs less than the shops and the character can wear it */
    if (b.st?.vendorDay !== day && this.worth(b) > 2500) { b.st = Object.assign(b.st || {}, { vendorDay: day }); this.vendorShop(b); }
    /* rares to an online collector, by trade */
    for (const it of b.a.ch.pack.items.filter((i: any) => SF.RARES.is(i))) {
      const buyer = this.collectors.find(x => x.online && goldOf(SF, x.a.ch) > SANDBOX.rare.max); if (!buyer) break;
      this.tradeFor(b, buyer, it, b.r.int(SANDBOX.rare.min, SANDBOX.rare.max));
    }
  }
  private vendorShop(b: Bot) {
    const c = this.c, W = this.W, SF = this.SF, ch = b.a.ch, budget = Math.min(this.worth(b) * .25, c.gold(b) + SF.count(ch.bank, 'gold'));
    for (const v of W.vendorsOf(c.REALM).live()) {
      if (v.quit) continue; const own = c.bots.find(x => x.id === v.owner); if (!own?.st?.stand) continue;
      for (const g of v.goods) {
        const it = g.it, slot = SF.ITEMS[it.id]?.slot || (SF.WEAPONS?.[it.id] ? 'weapon' : null); if (!slot || g.price > budget) continue;
        if (b.style === 'archer' && slot === 'weapon' || b.style === 'mage' && slot === 'weapon') continue;
        const cur = ch.equip[slot === 'weapon' ? 'weapon' : slot]; if (cur && !cur.starter && (c.ECO.prices[cur.id] || 0) >= (c.ECO.prices[it.id] || 0)) continue;
        if ((SF.EQ.strReq(it) || 0) > ch.str) continue;
        c.teleport(b.a, own.st.stand.x, own.st.stand.y + .3);
        if (this.cmd(b, 'vendor buy', () => W.vendor(b.id, { op: 'buy', at: v.keeper.nid, item: it.sid, price: g.price }))) continue;
        this.d.vendorSales++; this.d.vendorGold += g.price;
        this.why('equip vendor piece', W.item(b.id, { op: 'equip', item: it.sid })); this.commit(b.id); return;
      }
    }
  }
  /* each world hour: the outlaw's counts stay (SHORTCUT), a bounty hunter brings down an outlaw with a bounty on its head */
  hour(hour: number, day: number) {
    const c = this.c, W = this.W, SF = this.SF, B = W.contractsOf(c.REALM); void hour; void day;
    for (const out of this.outlaws) {
      if (!out.a.ghost) this.redden(out);
      if (out.a.ghost || !out.online || !B.contracts().some((x: any) => x.kind === 'bounty' && x.target === out.id)) continue;
      const hunter = c.bots.find(x => x.online && x.kind === 'hunter' && !x.red && x.style === 'warrior' && !x.a.ghost); if (!hunter) continue;
      c.teleport(hunter.a, out.a.s.x + .8, out.a.s.y);
      const before = new Set(W.remains.keys());
      W.die(out.a, hunter.name, hunter.a, true); this.d.outlawDeaths++; this.d.bountyKills++;
      out.busy = W.now + 1e9;
      for (const [nid, rm] of W.remains) if (!before.has(nid) && rm.owner === out.id) {   // the killer takes the gold off the body (lawful: a murderer's)
        for (const it of rm.cont.items.filter((i: any) => i.id === 'gold')) this.why('loot outlaw', c.w.item(hunter.id, { op: 'take', from: nid, item: it.sid }));
      }
      this.commit(hunter.id); this.commit(out.id);
    }
  }
  private dbgLast: any = null;
  private debugQty() {   // SIM_DEBUG_QTY: after every step, the tracked quantities against the journal (drained and still pending), and the rows of the step that broke them
    if (!this.start) return; const L = this.c.L, rows: Entry[] = []; const drained = this.recent; this.recent = []; for (const l of L.chars.values()) rows.push(...l); for (const l of L.grounds.values()) rows.push(...l);
    const net: Record<string, number> = Object.assign({}, this.net); for (const e of rows) for (const m of e.items || []) { if (!this.track.includes(m.def) || (m.from && m.to)) continue; net[m.def] = (net[m.def] || 0) + (m.to ? m.qty : -m.qty); }
    const { qty } = this.census();
    for (const def of this.track) { const want = (this.start[def] || 0) + (net[def] || 0), have = qty[def] || 0;
      if (want !== have && (!this.dbgLast || this.dbgLast[def] === 0)) { this.c.log(`QTY ${def}: have ${have}, journal ${want} at t=${this.W.now}; rows since last check:`); for (const e of drained.concat(rows)) if ((e.items || []).some(m => m.def === def) && !(this.dbgSeen.has(e))) this.c.log('   ' + JSON.stringify({ op: e.op, items: e.items.filter(m => m.def === def), detail: e.detail }).slice(0, 400)); }
      if (want !== have && def === 'ironbar') for (const b of this.crafters) this.c.log(`   before ${JSON.stringify(this.dbgBars[b.id])}`), this.c.log(`   ${b.name}: bars ${this.SF.count(b.a.ch.pack, 'ironbar')} pack items ${JSON.stringify(b.a.ch.pack.items.filter((i: any) => i.id === 'ironbar' || i.id === 'ore').map((i: any) => [i.id, i.qty, i.sid]))} craft ${JSON.stringify(b.a.craft)} said ${JSON.stringify(this.c.said.get('craft:' + b.id))}`);
      (this.dbgLast || (this.dbgLast = {}))[def] = want - have; }
    for (const e of rows) this.dbgSeen.add(e);
    for (const b of this.crafters) this.dbgBars[b.id] = { bars: this.SF.count(b.a.ch.pack, 'ironbar'), bank: this.SF.count(b.a.ch.bank, 'ironbar'), craft: b.a.craft, t: this.W.now };
  }
  private dbgSeen = new WeakSet<object>(); private recent: Entry[] = []; private dbgBars: any = {};
  beforeSteps(stepS: number) {
    const W = this.W; if (process.env.SIM_DEBUG_QTY) this.debugQty();
    W.vendorClock.set(this.c.REALM, Date.now() - stepS * 1000);   // SHORTCUT: the wage runs on world time (vendorPulse reads the wall clock)
    for (const out of this.outlaws) if (out.a.ghost && W.now - out.a.ghostAt > 15) {   // restored at its shrine, back to the hunt
      if (!this.why('outlaw restored', W.resurrect(out.id, 'bound'))) { out.busy = W.now; this.redden(out); this.commit(out.id); }
    }
    for (const b of this.crafters) if (!b.a.craft && b.st.making) { this.d.crafted += Math.max(0, this.SF.count(b.a.ch.pack, b.st.making.rid) - b.st.making.before); const r = b.st.making.ord && this.orders.get(b.st.making.ord); if (r && b.st.making.rid !== 'ironbar') r.made += Math.max(0, this.SF.count(b.a.ch.pack, b.st.making.rid) - b.st.making.before); b.st.making = null; }
  }
  act(b: Bot, day: number) {
    if (b.kind === 'crafter') this.crafter(b, day); else if (b.kind === 'trader') this.trader(b, day); else if (b.kind === 'collector') this.collector(b, day);
    if (b.busy <= this.W.now) b.busy = this.W.now + 10;
  }
  offline(b: Bot, day: number) { if (b.kind === 'crafter') { this.W.craft(b.id, { op: 'stop' }); this.vendorCare(b, day); } }

  /* ---------- the books: escrow, item ids, rares, quantities ---------- */
  heldGold() { const W = this.W, R = this.c.REALM; let g = W.contractsOf(R).held(); for (const v of W.vendorsOf(R).byId.values()) if (!v.gone) g += v.gold; return g; }
  private census() {
    const W = this.W, R = this.c.REALM, where = new Map<string, string[]>(), qty: Record<string, number> = {};
    const add = (it: any, place: string) => { if (!it) return; if (it.sid) { const l = where.get(it.sid); if (l) l.push(place); else where.set(it.sid, [place]); } if (this.track.includes(it.id)) qty[it.id] = (qty[it.id] || 0) + (it.qty || 1); if (it.items) for (const x of it.items) add(x, place); };
    for (const b of this.c.bots) for (const it of b.a.ch.pack.items.concat(b.a.ch.bank.items, Object.values(b.a.ch.equip || {}).filter(Boolean))) add(it, b.name);
    for (const [nid, rm] of W.remains) if (rm.realmId === R) for (const it of rm.cont.items) add(it, 'remains ' + nid);
    for (const v of W.vendorsOf(R).byId.values()) if (!v.gone) for (const g of v.goods) add(g.it, 'vendor ' + v.name);
    for (const r of W.contractsOf(R).byId.values()) if (!r.gone && r.k === 'o') for (const it of r.goods) add(it, 'parcel');
    for (const m of W.housesOf(R).values()) for (const it of (m.store ? [...m.store.values()] : [])) add(it, 'house');
    return { where, qty };
  }
  audit(label: string, holders: Map<string, number>, violations: string[]) {
    const W = this.W, R = this.c.REALM, B = W.contractsOf(R);
    if ((holders.get(CHOLDER) || 0) !== B.held()) violations.push(`${label}: the clerks hold ${B.held()} in escrow, the journal says ${holders.get(CHOLDER) || 0}`);
    for (const v of W.vendorsOf(R).byId.values()) if (!v.gone && (holders.get(vholder(v.id)) || 0) !== v.gold) violations.push(`${label}: vendor ${v.name} holds ${v.gold}, the journal says ${holders.get(vholder(v.id)) || 0}`);
    const { where, qty } = this.census();
    let dup = 0; for (const [sid, l] of where) if (l.length > 1 && dup++ < 5) violations.push(`${label}: item ${sid} is in ${l.length} places: ${l.join(', ')}`);
    for (const sid of this.raresHeld) if (!where.has(sid)) { violations.push(`${label}: a rare a player held (${sid}) is gone`); this.raresHeld.delete(sid); }
    if (!this.start) this.start = qty;
    for (const def of this.track) { const want = (this.start[def] || 0) + (this.net[def] || 0), have = qty[def] || 0; if (want !== have) violations.push(`${label}: ${have} ${def} exist, the journal says ${want}`); }
    for (const x of this.outlaws) { if (!x.a.ghost && W.lawOf(R).notoriety(x.id, W.now) !== 'murderer') violations.push(`${label}: the outlaw ${x.name} is not a murderer`); }
  }
  /* sim.ts hands every journal row here as it drains them: the quantities of the tracked goods that came into or left the world */
  journal(e: Entry) {
    if (process.env.SIM_DEBUG_QTY) this.recent.push(e);
    for (const m of e.items || []) { if (!this.track.includes(m.def) || (m.from && m.to)) continue; this.net[m.def] = (this.net[m.def] || 0) + (m.to ? m.qty : -m.qty); }
  }
  day() { const d = this.d; for (const k of Object.keys(d) as (keyof Day)[]) (this.t as any)[k] += d[k]; this.d = zero(); return d; }
  report() {
    const SF = this.SF, W = this.W, R = this.c.REALM, t = this.t;
    const tiers: any = {}; for (const [k, v] of Object.entries(this.tiers)) tiers[k] = Object.assign({}, v, { avgPay: Math.round(v.pay / v.n), avgListCost: Math.round(v.listCost / v.n), avgSpent: Math.round(v.spent / v.n), avgReward: Math.round(v.rewardValue / v.n), payOverList: v.listCost ? Math.round(100 * v.pay / v.listCost) / 100 : null, madePerNeed: v.need ? Math.round(100 * v.made / v.need) / 100 : null });
    const surplus: any = {}; for (const [k, v] of Object.entries(this.surplus)) if (v.n) surplus[k] = v;
    const routes = this.routesLog, probes = routes.filter(r => r.realized !== null);
    const vendors = [...W.vendorsOf(R).byId.values()].filter((v: any) => !v.gone).map((v: any) => ({ owner: this.c.bots.find(x => x.id === v.owner)?.name, gold: v.gold, goods: v.goods.length, quit: !!v.quit }));
    return { totals: t, workOrders: { tiers, openNow: this.orders.size }, surplus, regional: { bestRouteMargin: routes.length ? Math.max(...routes.map(r => r.best)) : null, positiveRoutes: t.positiveRoutes, plainPositive: t.plainPositive, cargoTrips: t.cargoTrips, routesChecked: t.routes,
      trips: probes.length, realized: probes.reduce((g, r) => g + (r.realized || 0), 0), profitableTrips: probes.filter(r => (r.realized || 0) > 0).length, sample: probes.slice(0, 5), oreSoldBy: this.oreTowns },
      vendors, contractsOpen: W.contractsOf(R).contracts().length, escrow: this.heldGold(), raresHeld: this.raresHeld.size, refusals: Object.fromEntries(Object.entries(this.refusals).sort((a, b) => b[1] - a[1]).slice(0, 25)),
      crafters: this.crafters.map(b => ({ name: b.name, craft: b.st.craft, town: b.st.plan.town, worth: goldOf(SF, b.a.ch), house: !!b.st.house, vendor: !!b.st.vendor })) };
  }
}
void goldIn;
