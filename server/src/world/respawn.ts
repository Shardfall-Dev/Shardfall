/* Busy hunting grounds (PL-07-01, docs/server/CREATURES.md "Busy hunting grounds"): creatures come back sooner where many hunt. OFF
   unless the server is started with BUSY_RESPAWN=true; off, nothing here is made or asked and the world is exactly as before.
   The same rule as busy ground for gatherers (regrowth.ts):
     · The land is cut into BUSY.cell-metre cells. A hunting ground is a cell and the eight around it (about 150 m across).
     · Supply: creatures a second the ground gives by itself, the sum over its spawners of pack / respawn time.
     · Demand: the characters who killed something of that ground within BUSY.headS seconds, each counted once, where it last killed
       (a pet's kill is its owner's), times what one hunter kills a second (BUSY.draw).
     · Speed-up: demand × BUSY.headroom / supply, never below 1 and never above BUSY.max. One hunter alone never hastens anything.
     · A spawner's next turn comes in its own time divided by the speed-up, never sooner than BUSY.minS; a turn that found no place out
       of everyone's sight is tried again after BUSY.retryS instead of a whole turn later.
   What never changes: how many a spawner holds (so the world never holds more creatures than it is full), that none appears within 22 m
   of a character, and everything slow on purpose: bosses, camps (their own recovery), spawners with a set delay, and any species that
   takes BUSY.slow seconds or more. Never saved: after a restart the ground is quiet until people hunt again.
   Economy: a hunter's gold is bound by what one can kill, and a ground gives at most BUSY.max times its own supply.
   Pure: no clock of its own; the caller gives the time. */
export const BUSY = {
  cell: 48,        // metres a side
  headS: 600,      // a hunter counts this long after its last kill there
  draw: .02,       // creatures a second one hunter kills while there is something to hunt (a kill about every 50 s)
  headroom: 1.5,   // aim for half again what they kill, so the next one is usually there
  max: 4,          // the most a respawn is hastened
  minS: 15,        // seconds: no turn comes sooner
  retryS: 10,      // seconds until a turn that found no place out of sight is tried again
  slow: 600,       // a species this slow is rare on purpose: never hastened
};
export interface HuntSpawner { x: number; y: number; type: string; max: number; pack?: number; boss?: boolean; camp?: string; delay?: number }

export class HuntingGrounds {
  private supply = new Map<number, number>();
  private at = new Map<string, { key: number; t: number }>();
  private heads = new Map<number, Map<string, number>>();
  constructor(spawners: HuntSpawner[], private respOf: (type: string) => number) {
    for (const s of spawners) if (this.may(s)) { const k = this.key(s); this.supply.set(k, (this.supply.get(k) || 0) + (s.pack || 1) / respOf(s.type)); }
  }
  /* may this spawner be hastened at all? */
  may(s: HuntSpawner) { const r = this.respOf(s.type); return s.max > 0 && !s.boss && !s.camp && !s.delay && r > 0 && r < BUSY.slow; }
  private key(s: { x: number; y: number }) { return Math.floor(s.y / BUSY.cell) * 65536 + Math.floor(s.x / BUSY.cell); }
  /* a character killed a creature of this spawner */
  killed(id: string, s: HuntSpawner, now: number) {
    const key = this.key(s), was = this.at.get(id); if (was && was.key !== key) this.drop(id, was.key);
    this.at.set(id, { key, t: now }); let h = this.heads.get(key); if (!h) this.heads.set(key, h = new Map()); h.set(id, now);
  }
  private drop(id: string, key: number) { const h = this.heads.get(key); if (h) { h.delete(id); if (!h.size) this.heads.delete(key); } }
  headsNear(s: { x: number; y: number }, now: number) {
    if (!this.heads.size) return 0; const k0 = this.key(s); let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const key = k0 + dy * 65536 + dx, h = this.heads.get(key); if (!h) continue;
      for (const [id, t] of h) if (now - t <= BUSY.headS) n++; else { this.drop(id, key); this.at.delete(id); }
    }
    return n;
  }
  supplyNear(s: { x: number; y: number }) { const k0 = this.key(s); let v = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) v += this.supply.get(k0 + dy * 65536 + dx) || 0; return v; }
  /* how much sooner this spawner's next turn comes: 1 (its own time) to BUSY.max */
  speedAt(s: HuntSpawner, now: number) {
    if (!this.may(s)) return 1; const heads = this.headsNear(s, now); if (heads <= 1) return 1;
    return Math.min(BUSY.max, Math.max(1, heads * BUSY.draw * BUSY.headroom / this.supplyNear(s)));
  }
  info(now: number) { let hunters = 0; for (const a of this.at.values()) if (now - a.t <= BUSY.headS) hunters++; return { hunters, grounds: this.heads.size }; }
}
