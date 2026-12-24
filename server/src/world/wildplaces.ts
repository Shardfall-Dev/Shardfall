/* The wild places' caches online (docs/design/WILD_PLACES.md; the places, waits and contents in shared/wildplaces.js, SF_WILDPLACES). The
   offline game's src/wildplaces.js wpTick in every realm: at the middle of each place a ground pile of kind 'cache' (coin and the region's
   goods), filled again hours after it was taken and never while a living character is near. It is an ordinary pile: open to all, saved with
   the ground. The waits are not saved: a restart rolls them afresh, and a cache still lying from before it is found again by its place.
   The named foes need nothing here: they are ordinary creatures on ordinary spawners (server/data/population.json).
   Once every CFG.every seconds (World.guard 'wildplaces'). */
import WP = require('../../../shared/wildplaces');

export interface PlacesHost {
  now(): number;
  realms(): string[];
  rng(): number;
  /* the caches lying in the realm, by their place's id: how many things are in one and the seconds it still lies */
  lying(realmId: string): Map<string, { n: number; left: number }>;
  /* a living character within r metres of the place */
  near(realmId: string, site: WP.Site, r: number): boolean;
  /* put a filled cache down; how many things it holds */
  fill(realmId: string, site: WP.Site): number;
  /* what is left of an opened cache lies this much longer */
  fade(realmId: string, site: WP.Site, left: number): void;
}

export class WildPlaces {
  private realms = new Map<string, Map<string, WP.CacheState>>();
  stats = { filled: 0, faded: 0 };
  constructor(private host: PlacesHost) {}
  private of(realmId: string) {
    let m = this.realms.get(realmId);
    if (!m) { const now = this.host.now(); this.realms.set(realmId, m = new Map(WP.SITES.map(s => [s.id, WP.fresh(now, () => this.host.rng())]))); }
    return m;
  }
  /* a place's state (tests) */
  state(realmId: string, id: string) { return this.of(realmId).get(id) || null; }
  step() {
    const now = this.host.now(), rng = () => this.host.rng();
    for (const realmId of this.host.realms()) {
      const m = this.of(realmId), lying = this.host.lying(realmId);
      for (const s of WP.SITES) {
        const st = m.get(s.id)!, c = lying.get(s.id);
        const a = WP.think(st, now, { n: c ? c.n : 0, left: c ? c.left : 0, near: !c && st.n === null && now >= st.at && this.host.near(realmId, s, WP.CFG.clear) }, rng);
        if (!a) continue;
        if (a.do === 'fade') { this.host.fade(realmId, s, a.left); this.stats.faded++; } else { st.n = this.host.fill(realmId, s); this.stats.filled++; }
      }
    }
  }
  /* tests: every empty place's wait is over now */
  hurry(realmId: string) { const now = this.host.now(); for (const st of this.of(realmId).values()) if (st.n === null) st.at = now; }
}
