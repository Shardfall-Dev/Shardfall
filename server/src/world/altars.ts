/* SBX-10 — blood altars online (docs/design/BLOOD_ALTARS.md). The offline game's src/altars.js in every realm, on the same shared rules
   (shared/altars.js, SF_ALTARS): four ruined altars at fixed places in the wild land. A living character stepping onto an idle altar's
   stones wakes its rite; once a second AL.think says what comes next: a creature of the stage out of the ring round the altar (one a
   beat while fewer than the stage's number are out), the next stage once its kills are made (any hand: a party, a rival, a pet, a
   guard), after the fourth stage the boss on the altar (an existing creature scaled, tinted and given the boss flag: its own species,
   exported from the game, server/data/population.json). The boss's death cools the altar for AL.CFG.cool seconds; with no living
   character within AL.CFG.holdR for AL.CFG.leave seconds the rite fails and its creatures are banished.
   The creatures are the alt:<type> spawners' (never filling by themselves) and are never saved (passing, as the road's encounters):
   rule 7 of docs/server/LIVING_WORLD.md leaves out what a restart may simply drop, so a restart finds every altar idle. Their bodies
   and the boss's are ordinary remains: full loot, open to all (PvP law and the Greenhand standing apply as anywhere).
   Everyone within AL.CFG.tellR of an altar is told its lines and, every AL.CFG.stateEvery seconds and at every change, its state
   (combat { k: 'altar', id, ph, stage, kills, need, left, msg? }), which src/altars.js altOnNews draws. */
import AL = require('../../../shared/altars');
import type { Creature } from './creatures';

export interface AltarChar { x: number; y: number; ghost: boolean }
export interface AltarHost {
  now(): number;
  realms(): string[];
  chars(realmId: string): AltarChar[];
  spawn(realmId: string, type: string, x: number, y: number): Creature | null;   // an alt:<type> creature standing there, or null
  banish(realmId: string, c: Creature): void;
  alive(realmId: string, c: Creature): boolean;
  tell(realmId: string, x: number, y: number, r: number, payload: Record<string, unknown>): void;
  bossName(type: string): string;
}
interface Rite { st: AL.State; list: Creature[]; boss: Creature | null; toldAt: number }

export class Altars {
  private realms = new Map<string, Map<string, Rite>>();
  stats = { woken: 0, spawned: 0, kills: 0, bosses: 0, won: 0, failed: 0, refused: 0 };
  constructor(private host: AltarHost) {}
  /* a realm's rites, made idle when first asked for */
  of(realmId: string) {
    let m = this.realms.get(realmId);
    if (!m) { m = new Map(); for (const s of AL.SITES) m.set(s.id, { st: AL.fresh(), list: [], boss: null, toldAt: -1e9 }); this.realms.set(realmId, m); }
    return m;
  }
  rite(realmId: string, id: string) { return this.of(realmId).get(id) || null; }
  view(realmId: string, id: string) { const s = AL.byId(id), r = this.rite(realmId, id); return s && r ? AL.view(s, r.st, this.host.now()) : null; }
  /* is c one of an altar's creatures (its rite, its boss)? */
  owns(realmId: string, c: Creature) { for (const r of this.of(realmId).values()) if (r.boss === c || r.list.includes(c)) return true; return false; }
  /* once a second */
  step() { for (const realmId of this.host.realms()) for (const s of AL.SITES) this.stepOne(realmId, s); }
  private stepOne(realmId: string, s: AL.Site) {
    const R = this.of(realmId).get(s.id)!, st = R.st, now = this.host.now();
    /* deaths first (any hand); a creature tamed, banished or sunk leaves the rite without counting */
    if (R.list.length) {
      const keep: Creature[] = [];
      for (const c of R.list) {
        if (c.dead) { this.stats.kills++; AL.killed(s, st, now, false); continue; }
        if (c.pet || !this.host.alive(realmId, c)) continue;
        keep.push(c);
      }
      R.list = keep;
    }
    if (R.boss && (R.boss.dead || R.boss.pet || !this.host.alive(realmId, R.boss))) {
      const b = R.boss; R.boss = null;
      if (b.dead) { for (const a of AL.killed(s, st, now, true)) this.act(realmId, s, R, a); }
      else if (st.ph === 'boss') AL.unspawn(st, true);
    }
    let wake = false, near = false;
    if (st.ph !== 'cool') {
      const w2 = AL.CFG.wakeR ** 2, h2 = AL.CFG.holdR ** 2;
      for (const c of this.host.chars(realmId)) { if (c.ghost) continue; const d2 = (c.x - s.x) ** 2 + (c.y - s.y) ** 2; if (d2 <= h2) { near = true; if (d2 <= w2) { wake = true; break; } } }
      if (st.ph === 'idle' && !near) return;   // nothing to do at an idle altar nobody is near
    }
    const before = st.ph + st.stage + ':' + st.kills;
    for (const a of AL.think(s, st, now, { wake, near, alive: R.list.length, boss: !!R.boss })) this.act(realmId, s, R, a);
    if (before !== st.ph + st.stage + ':' + st.kills || now - R.toldAt >= AL.CFG.stateEvery) this.tellState(realmId, s, R);
  }
  private tellState(realmId: string, s: AL.Site, R: Rite, msg?: string | null) {
    R.toldAt = this.host.now(); const v: Record<string, unknown> = Object.assign({ k: 'altar' } as Record<string, unknown>, AL.view(s, R.st, R.toldAt)); if (msg) v.msg = msg;
    this.host.tell(realmId, s.x, s.y, AL.CFG.tellR, v);
  }
  private call(realmId: string, s: AL.Site, type: string, pts: AL.Spot[]) {
    for (const [x, y] of pts) { const c = this.host.spawn(realmId, type, x, y); if (!c) continue; c.passing = true; c.home = { x: s.x, y: s.y }; c.fedAt = 1e12; this.stats.spawned++; return c; }   // fedAt: never hungry, they hunt no deer and keep to the altar's foes (creatures.ts hungry)
    return null;
  }
  private act(realmId: string, s: AL.Site, R: Rite, a: AL.Act) {
    const st = R.st;
    if (a.do === 'spawn') { const c = this.call(realmId, s, a.type!, AL.spots(s, st.serial)); if (c) R.list.push(c); else { this.stats.refused++; AL.unspawn(st, false); } return; }
    if (a.do === 'boss') {
      const c = this.call(realmId, s, a.type!, AL.bossSpots(s)); if (!c) { this.stats.refused++; AL.unspawn(st, true); return; }
      R.boss = c; this.stats.bosses++; this.tellState(realmId, s, R, AL.lineOf(s, a, this.host.bossName(a.type!))); return;
    }
    if (a.do === 'fail') { for (const c of R.list.concat(R.boss ? [R.boss] : [])) if (!c.dead && this.host.alive(realmId, c)) this.host.banish(realmId, c); R.list = []; R.boss = null; this.stats.failed++; }
    if (a.do === 'wake') this.stats.woken++;
    if (a.do === 'won') this.stats.won++;
    const line = AL.lineOf(s, a); if (line || a.do === 'cooled') this.tellState(realmId, s, R, line);
  }
  snapshot(realmId: string) { return { sites: AL.SITES.map(s => { const R = this.rite(realmId, s.id)!; return Object.assign(AL.view(s, R.st, this.host.now()), { alive: R.list.length, boss: !!R.boss }); }), stats: this.stats }; }
}
