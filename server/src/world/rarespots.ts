/* Rare spawns online (owner 2026-12-19; docs/design/GROUND_ITEMS.md; rules src/furniture.js SF.RARES.SPOTS / SPAWN / spotItem).
   As the old game's daily rares: fixed spots in the towns' kitchens, inns, libraries, chapels and temples, and one deep in each dungeon,
   now and then have a rare lying on the floor for whoever finds it first. A spot holds one at a time, as a ground pile of kind 'rare'
   (an ordinary ground item: drawn as its backpack picture, picked up with a click, saved with the ground, decays after SPAWN.life).
   Once it is taken or has crumbled the spot waits SPAWN.again; after a fresh start each spot first waits a random part of
   SPAWN.first. The waits are not saved: a restart rolls them afresh (the old game's rares came with its daily restart), but a find
   still lying from before the restart is the ground's (restored with it) and keeps its spot taken until it goes. Once every
   SPAWN.every seconds (World.guard 'rarespots'). */
export interface RareSpotHost {
  now(): number;
  realms(): string[];
  rules(): any;   // SF
  rng(): number;
  /* a rare pile still lying at (x, y) in the realm: its nid, or null */
  lyingAt(realmId: string, x: number, y: number): number | null;
  alive(realmId: string, nid: number): boolean;
  /* put the item down at the spot as a rare pile; its nid */
  place(realmId: string, spotId: string, x: number, y: number, item: any): number;
}
interface SpotState { at: number; nid: number | null }

export class RareSpots {
  private realms = new Map<string, Map<string, SpotState>>();
  stats = { spawned: 0, taken: 0 };
  constructor(private host: RareSpotHost) {}
  private of(realmId: string) {
    let m = this.realms.get(realmId);
    if (!m) {
      m = new Map(); const R = this.host.rules().RARES, now = this.host.now();
      for (const [id, x, y] of R.SPOTS) { const nid = this.host.lyingAt(realmId, x, y); m.set(id, { at: now + R.spotWait(true, () => this.host.rng()), nid }); }
      this.realms.set(realmId, m);
    }
    return m;
  }
  /* a spot's state (tests) */
  spot(realmId: string, id: string) { return this.of(realmId).get(id) || null; }
  step() {
    const R = this.host.rules().RARES, now = this.host.now();
    for (const realmId of this.host.realms()) {
      const m = this.of(realmId);
      for (const s of R.SPOTS) {
        const st = m.get(s[0])!;
        if (st.nid !== null) { if (this.host.alive(realmId, st.nid)) continue; st.nid = null; st.at = now + R.spotWait(false, () => this.host.rng()); this.stats.taken++; continue; }
        if (now < st.at) continue;
        st.nid = this.host.place(realmId, s[0], s[1], s[2], R.spotItem(s, () => this.host.rng())); this.stats.spawned++;
      }
    }
  }
  /* GM and tests: every spot's wait over now */
  hurry(realmId: string) { const now = this.host.now(); for (const st of this.of(realmId).values()) if (st.nid === null) st.at = now; }
}
