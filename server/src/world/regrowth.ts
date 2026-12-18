/* Busy ground regrows faster (docs/server/GATHERING.md "Busy ground"). A node still runs dry and you still move on, as in the old
   game; what changes is how soon a spent node comes back when many people work the same stretch of land.
     · The land is cut into CROWD.cell-metre cells. Around a node, the ground is its cell and the eight around it (a square of about
       a hundred metres: as far as a gatherer walks to the next node).
     · Supply: what that ground gives by itself, in yielding strokes a second, the sum over its nodes of the same kind and grade of
       stock / refill (SF.REGIONS, a dungeon level's own stock, 6-11 a forage ground). It comes from the resource layer, the same for
       every realm, and is worked out once a cell.
     · Demand: the gatherers working that ground now, each counted once, where it last started or made a stroke within CROWD.headS
       seconds (so a crowd that stands at spent nodes still counts), times what one gatherer draws a second (CROWD.draw: one stroke of
       SF.GATHER_TIME plus the pause, about 70 % of them yielding). Townsfolk do not count.
     · A node that runs dry refills in its region's time divided by the speed-up, demand × CROWD.headroom / supply, never below 1 and
       never above CROWD.max, and never sooner than CROWD.minRefill seconds.
   Economy: one gatherer still yields at most what one gatherer alone on fresh ground yields (a stroke takes its time), which is the
   rate tools/economy/shop_purses.py and the economy sim already count for every miner; and the ground as a whole gives at most
   CROWD.max times its own supply. tools/economy/gather_crowd.ts plays a crowd for an hour and checks both.
   Ground banks (SF.BANK, docs/design/GROUND_BANKS.md) are hastened the same way, against what the ground's banks give by themselves:
   one bank per 8 m square holding a node of that kind and grade, its mean size over its mean refill time (bankRefill). One gatherer
   alone (or one macro standing still) never hastens anything, so a lone square still takes its full time.
   The offline game is one player: one gatherer never outdraws the ground, so offline refills stay the region's (speed-up 1).
   Pure: no I/O, no clock of its own; the caller gives the time. */

export const CROWD = {
  cell: 32,            // metres a side
  headS: 180,          // a gatherer counts this long after its last start or stroke there
  draw: { mining: .33, lumberjacking: .33, forage: .6 } as Record<string, number>,   // yielding strokes a second, one gatherer
  headroom: 1.5,       // aim for half again what the crowd draws, so the next node is usually ready
  max: 6,              // the most a refill is hastened
  minRefill: 20,       // seconds: no node comes back sooner
  bankHeadroom: 3,     // banks: aim for three times what the crowd draws (a crowd bunches on the nearest squares)
  bankMax: 20,         // the most a ground bank's timer is hastened (SF.BANK: a square holds a few nodes' worth, so a crowd needs more)
  bankMinRefill: 30,  // seconds: no square comes back sooner
};
const KINDS: Record<string, number> = { mining: 1, lumberjacking: 2, forage: 3 };

export interface CrowdLayer { W: number; H: number; layer: Uint8Array; levels: [number, number, number, string][] }
export interface CrowdSpot { skill: string; tier: number; x: number; y: number }

/* game.js hash(x, y): a forage ground's stock (gather.ts hashXY, repeated so this file stands alone) */
const hashXY = (x: number, y: number) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };

/* the natural supply of every cell, by kind and grade: yielding strokes a second. Shared by the realms (one layer). */
const SUPPLY = new WeakMap<Uint8Array, Map<number, Float64Array>>();
function cellSupply(R: CrowdLayer, SF: any, cx: number, cy: number): Float64Array {
  let m = SUPPLY.get(R.layer); if (!m) SUPPLY.set(R.layer, m = new Map());
  const key = cy * 65536 + cx; let s = m.get(key); if (s) return s;
  s = new Float64Array(16); const C = CROWD.cell;
  if (cx >= 0 && cy >= 0) for (let y = cy * C; y < Math.min(R.H, cy * C + C); y++) for (let x = cx * C; x < Math.min(R.W, cx * C + C); x++) {
    const b = R.layer[y * R.W + x], k = b & 3; if (!k) continue; const tier = (b >> 2) & 3;
    let stock: number, refill: number;
    if (k === 3) { stock = 6 + (hashXY(x, y) % 6); refill = 300; }
    else {
      refill = SF.REGIONS[tier].refill; stock = SF.REGIONS[tier].stock;
      if (k === 1) for (const L of R.levels) if (x >= L[0] && x < L[0] + L[2] && y >= L[1] && y < L[1] + L[2]) { const d = SF.DUNGEON_ORE[L[3]]; if (d) stock = d.stock; break; }
    }
    s[k * 4 + tier] += stock / refill;
  }
  m.set(key, s); return s;
}

/* what the banks of a cell give by themselves, by kind and grade: yielding strokes a second (SF.BANK; mean size over mean refill) */
const BANK_SUPPLY = new WeakMap<Uint8Array, Map<number, Float64Array>>();
function cellBankSupply(R: CrowdLayer, SF: any, cx: number, cy: number): Float64Array {
  let m = BANK_SUPPLY.get(R.layer); if (!m) BANK_SUPPLY.set(R.layer, m = new Map());
  const key = cy * 65536 + cx; let s = m.get(key); if (s) return s;
  s = new Float64Array(16); const C = CROWD.cell, B = SF.BANK.size;
  if (cx >= 0 && cy >= 0) for (let by = cy * C; by < Math.min(R.H, cy * C + C); by += B) for (let bx = cx * C; bx < Math.min(R.W, cx * C + C); bx += B) {
    const seen = new Map<number, number>();   // kind·4 + tier → the stock of the square's first such node
    for (let y = by; y < Math.min(R.H, by + B); y++) for (let x = bx; x < Math.min(R.W, bx + B); x++) {
      const b = R.layer[y * R.W + x], k = b & 3; if (k !== 1 && k !== 2) continue; const tier = (b >> 2) & 3, i = k * 4 + tier; if (seen.has(i)) continue;
      let stock = SF.REGIONS[tier].stock;
      if (k === 1) for (const L of R.levels) if (x >= L[0] && x < L[0] + L[2] && y >= L[1] && y < L[1] + L[2]) { const d = SF.DUNGEON_ORE[L[3]]; if (d) stock = d.stock; break; }
      seen.set(i, stock);
    }
    for (const [i, stock] of seen) { const c = SF.BANK[i >> 2 === 1 ? 'mining' : 'lumberjacking']; s[i] += stock * (c.mult[0] + c.mult[1]) / 2 / (SF.REGIONS[i & 3].refill * (c.wait[0] + c.wait[1]) / 2); }
  }
  m.set(key, s); return s;
}

/* one realm's gatherers at work: who works where (a character counts in one place at a time) */
export class Crowd {
  private at = new Map<string, { key: number; t: number }>();
  private heads = new Map<number, Map<string, number>>();   // cell key (cy·65536 + cx)·16 + kind·4 + tier → character → last seen
  constructor(private R: CrowdLayer, private SF: any) {}
  private keyOf(s: CrowdSpot) { const k = KINDS[s.skill]; if (!k) return -1; const C = CROWD.cell; return ((Math.floor(s.y / C) * 65536 + Math.floor(s.x / C)) * 16) + k * 4 + s.tier; }
  /* a character started or made a stroke at this node */
  worked(id: string, s: CrowdSpot, now: number) {
    const key = this.keyOf(s); if (key < 0) return;
    const was = this.at.get(id); if (was && was.key !== key) { const h = this.heads.get(was.key); if (h) { h.delete(id); if (!h.size) this.heads.delete(was.key); } }
    this.at.set(id, { key, t: now });
    let h = this.heads.get(key); if (!h) this.heads.set(key, h = new Map()); h.set(id, now);
  }
  /* gatherers working the ground around a node (its cell and the eight around it) */
  headsNear(s: CrowdSpot, now: number) {
    const k = KINDS[s.skill]; if (!k) return 0; const C = CROWD.cell, cx = Math.floor(s.x / C), cy = Math.floor(s.y / C); let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const key = ((cy + dy) * 65536 + (cx + dx)) * 16 + k * 4 + s.tier, h = this.heads.get(key); if (!h) continue;
      for (const [id, t] of h) if (now - t <= CROWD.headS) n++; else { h.delete(id); const a = this.at.get(id); if (a && a.key === key) this.at.delete(id); }
      if (!h.size) this.heads.delete(key);
    }
    return n;
  }
  /* what the ground around a node gives by itself, yielding strokes a second */
  supplyNear(s: CrowdSpot) {
    const k = KINDS[s.skill]; if (!k) return 0; const C = CROWD.cell, cx = Math.floor(s.x / C), cy = Math.floor(s.y / C); let v = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) v += cellSupply(this.R, this.SF, cx + dx, cy + dy)[k * 4 + s.tier];
    return v;
  }
  /* what the ground's banks around a node give by themselves (SF.BANK), yielding strokes a second */
  bankSupplyNear(s: CrowdSpot) {
    const k = KINDS[s.skill]; if (k !== 1 && k !== 2) return 0; const C = CROWD.cell, cx = Math.floor(s.x / C), cy = Math.floor(s.y / C); let v = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) v += cellBankSupply(this.R, this.SF, cx + dx, cy + dy)[k * 4 + s.tier];
    return v;
  }
  /* how much sooner a node there refills: 1 (its region's time) to CROWD.max (banks: against the banks' own supply) */
  speedAt(s: CrowdSpot, now: number, banks = false) {
    const heads = this.headsNear(s, now); if (heads <= 1) return 1;
    const sup = banks ? this.bankSupplyNear(s) : this.supplyNear(s); if (!(sup > 0)) return banks ? CROWD.bankMax : CROWD.max;
    return Math.min(banks ? CROWD.bankMax : CROWD.max, Math.max(1, heads * (CROWD.draw[s.skill] || 0) * (banks ? CROWD.bankHeadroom : CROWD.headroom) / sup));
  }
  /* the refill time of a node that runs dry now: its region's base time, hastened by the crowd */
  refill(s: CrowdSpot, base: number, now: number, banks = false) {
    const v = this.speedAt(s, now, banks), floor = banks ? CROWD.bankMinRefill : CROWD.minRefill; return v <= 1 ? base : Math.max(Math.min(base, floor), base / v);
  }
  /* forget everyone not seen for a while (called with the refill pulse) */
  prune(now: number) {
    for (const [id, a] of this.at) if (now - a.t > CROWD.headS) { this.at.delete(id); const h = this.heads.get(a.key); if (h) { h.delete(id); if (!h.size) this.heads.delete(a.key); } }
  }
  get size() { return this.at.size; }
}
