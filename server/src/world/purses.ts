/* Shop purses online — owner decision D-03 (2026-12-06), MP-06-01: a shop pays for what it buys out of its own gold.
   Every shop counter of a realm (server/data/economy.json posts of kind 'shop') keeps one purse, shared by everyone in that realm:
     · a fresh purse holds PURSES.purse gold;
     · selling to the shop is paid from it: the keeper takes as many as the purse covers at the unit price, and refuses when it
       covers none (the offline rule, src/world.js SIM.mktSell);
     · buying from the shop puts the price into it, up to PURSES.cap; what is above the cap pays the keeper's suppliers and leaves
       the economy (SIM.mktBuy). That gold was a player's: it moves, it is not made;
     · a purse below PURSES.purse refills toward it by PURSES.refillPerHour of real time (never above PURSES.purse by refilling),
       counted lazily from world time, and over a downtime from the time the realm was away. Only this refill makes gold: the
       realm's shops together can never make more than (shops × refillPerHour) an hour, however many play.
   The numbers and the reasoning: docs/server/SHOP_PURSES.md and tools/economy/shop_purses.py (which checks them).
   A purse is not money supply: it is a limit on the 'shop_sell' faucet (docs/server/ECONOMY_LEDGER.md). Saved as the living
   system 'purses' (game.world_state) every minute and at shutdown; a crash can give back at most the last minute's drawdown,
   the same window as the resource nodes (docs/server/GATHERING.md). Pure apart from the clock it is given. */
import type { WorldSystem } from './living';

export const PURSES = { purse: 1000, cap: 3000, refillPerHour: 150 };
export interface Purse { g: number; t: number }

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const refill = (p: Purse, now: number) => {
  if (p.g < PURSES.purse && now > p.t) p.g = Math.min(PURSES.purse, p.g + PURSES.refillPerHour * (now - p.t) / 3600);
  p.t = now;
};

export class Purses {
  readonly map = new Map<string, Purse>();
  constructor(private keys: () => string[], private now: () => number) {}
  /* the purse of a shop (by its post key), brought up to now; made full the first time */
  of(key: string): Purse {
    const now = this.now(); let p = this.map.get(key);
    if (!p) this.map.set(key, p = { g: PURSES.purse, t: now }); else refill(p, now);
    return p;
  }
  gold(key: string): number { return Math.floor(this.of(key).g); }
  /* the realm's purses for the save: whole gold, every known shop */
  pack(): { g: Record<string, number> } {
    const g: Record<string, number> = {}; for (const k of this.keys()) g[k] = Math.round(this.of(k).g * 100) / 100; return { g };
  }
  /* back from the save: shops that no longer exist are dropped, a bad value means a full purse, and the time the realm was away
     refills them. Returns what was restored and dropped. */
  unpack(data: any, away: number): { restored: number; dropped: number } {
    this.map.clear(); const now = this.now(), known = new Set(this.keys()); let restored = 0, dropped = 0;
    const g = data && typeof data === 'object' && data.g && typeof data.g === 'object' ? data.g : null;
    if (!g) throw new Error('purses row: no purses');
    for (const k of Object.keys(g)) {
      const v = g[k]; if (!known.has(k) || !fin(v) || v < 0) { dropped++; continue; }
      const p: Purse = { g: Math.min(PURSES.cap, v), t: now - Math.max(0, fin(away) ? away : 0) }; refill(p, now); this.map.set(k, p); restored++;
    }
    return { restored, dropped };
  }
}

/* the living system: one row per realm (key 'purses'). Nothing to pulse: refills are counted when a purse is used or saved. */
export function pursesSystem(purses: () => Purses | null, note: (what: string, extra: Record<string, unknown>) => void = () => {}): WorldSystem {
  return { key: 'purses', version: 1,
    restore(saved, away) {
      const p = purses(); if (!p) return;
      if (!saved) { p.map.clear(); return; }
      if (saved.version !== 1) throw new Error('purses row: unknown version ' + saved.version);
      note('shop purses restored', Object.assign(p.unpack(saved.data, away), { awayS: Math.round(away) }));
    },
    snapshot: () => { const p = purses(); return p ? p.pack() : { g: {} }; } };
}
