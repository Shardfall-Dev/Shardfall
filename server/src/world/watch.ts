/* MP-04-03 — the town watch online (the PvP law, part 2; docs/design/PVP_LAW.md).
   The offline game's guards (src/npcfight.js guardFightTick, npcCallGuards; src/law.js lawGuardTarget) in every realm, for players:
     · every guard who fights offline stands at his post (server/data/resources.json `watch.posts`, exported from the game's own
       LIFE.npcs: Mynoc's wardens, Vespar's watch, Skara's ranger, Moonglen's wardens, Abeerdoom's royal guards, watch and wardens);
     · a guard fights only a character the law makes a target (shared/law.js): grey (criminal) or red (murderer). He sees one within
       his sight (NPC_GUARD_SIGHT, 16 m) and line of sight, inside his own town's jurisdiction, and goes for it; twice a second he looks;
     · a cry brings them: a crime that a townsperson or a guard sees (LAW_WITNESS, 14 m), or a character saying "Guards!" overhead
       (game.js lawCallOut). The nearest answer first, two at most (three in Abeerdoom, whose watch hears a cry across the whole
       city, the bells carry it, but only a guard with a clear straight walk to the caller answers): npcCallGuards;
     · he walks straight at it (allyStep: SF.WALK, sliding round what stands in his way) and swings his glaive on his own swing timer,
       with the guard's fighting profile (NPC_FIGHT.guard: Swordsmanship 90, Tactics 90, Anatomy 70) through the one blow resolver
       (combat.ts characterSwing) against the character's own armour, parrying and wards;
     · he gives up when it dies, hides, leaves the realm, stops being a lawful target (the grey flag runs out), runs 12 m past the
       jurisdiction, more than 24 m away, or out of his sight for 6 s; then he walks back to his post (unseen, he is simply there).
   · creatures too (MP-04-03b, npcThreat): a creature fighting a character, a pet or a townsperson (stalking it, winding up or
     recovering from a blow), or one hostile to townsfolk within 5 m of the guard, inside his town and in his sight, is his foe
     before any grey or red; he only looks for one where a character could see him (nothing is fought for nobody).
   Differences from offline, on purpose: online guards are not targets (nobody can strike or kill one; the classic watch could not be
   fought either), so a creature he strikes does not turn on him (offline one often did) and keeps on whom it was after; and
   Abeerdoom's guards stand their posts rather than walking their shift routes.
   Live state only, nothing saved: a restart puts every guard at his post. */
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');

export type Post = [number, number, string, string];   // [x, y, town, name]
export interface Jur { c?: [number, number]; r?: number; box?: [number, number, number, number]; k?: number; holes?: [number, number, number, number][] }
export interface WatchData { posts: Post[]; jur: Record<string, Jur>; sight: number; call: number; wide: number; witness: number }

export const WATCH = {
  scan: .5,          // seconds between two looks for a grey or red in sight (guardFightTick)
  busy: 8,           // a guard already fighting this close to his foe does not answer a cry
  letGo: 12,         // metres past the jurisdiction before he lets a runaway go
  farMul: 1.5,       // and beyond sight × this
  unseen: 6,         // seconds out of his sight
  reachMul: .9,      // he swings once his foe is within the glaive's reach × this
  home: .3,          // back at his post
  wideTown: 'abeerdoom',
  cryGap: 6,         // seconds between two "Guards!" from one character (game.js lawCallOut)
};
/* a creature hostile to townsfolk this close to a guard is a threat even when it fights nobody (npcThreat: dist < 5) */
export const GUARD_CLOSE = 5;
/* the guard's fighting profile (src/npcfight.js NPC_FIGHT.guard) */
export const GUARD_FIGHTER = { str: 85, dex: 70, int: 40, weapon: 'glaive', skills: { swordsmanship: 90, tactics: 90, anatomy: 70, parrying: 60, wrestling: 60 } as Record<string, number> };

/* inside a town's jurisdiction (game.js lawRegion / npcInJurisdiction / abeerdoom-life.js ablJur)? slack: metres beyond the edge */
export function inJur(j: Jur | undefined, x: number, y: number, slack = 0): boolean {
  if (!j) return false;
  if (j.box) {
    const [x0, y0, x1, y1] = j.box, k = (j.k || 0) + slack;
    if (x < x0 - k || y < y0 - k || x > x1 + k || y > y1 + k) return false;
    const tx = Math.floor(x), ty = Math.floor(y);
    for (const h of j.holes || []) if (tx >= h[0] && tx <= h[2] && ty >= h[1] && ty <= h[3]) return false;   // the cemetery: the watch stops at its fence
    return true;
  }
  return !!j.c && Math.hypot(x - j.c[0], y - j.c[1]) < (j.r || 0) + slack;
}
/* the town whose jurisdiction holds this point, or null (game.js lawRegion's 'wild') */
export function townAt(d: WatchData, x: number, y: number): string | null { for (const t in d.jur) if (inJur(d.jur[t], x, y)) return t; return null; }

export interface Guard {
  kind: 'guard'; nid: number; realmId: string; s: { x: number; y: number; sect: number }; speed: number; changed: boolean; cell: number; slot: number;
  post: { x: number; y: number }; town: string; name: string;
  foe: string | null; foeSeen: number; scanAt: number; sw: any;
  beast: number;   // MP-04-03b: the creature (nid) he is fighting, 0: none; never both a foe and a beast
}
/* a creature a guard may fight: where it stands */
export interface Beast { nid: number; x: number; y: number }
/* a character a guard may fight now: alive, seen, in the guard's realm, grey or red */
export interface Offender { id: string; nid: number; x: number; y: number; noto: 'criminal' | 'murderer' }
export interface WatchHost {
  now(): number;
  world(realmId: string): COL.World;
  nextNid(): number;
  place(g: Guard): void;
  seen(realmId: string, x: number, y: number): boolean;            // a character could see this point
  los(realmId: string, x0: number, y0: number, x1: number, y1: number): boolean;
  offenders(realmId: string, x: number, y: number, r: number): Offender[];   // lawful targets for a guard within r
  offender(realmId: string, id: string): Offender | null;           // this one, if still a lawful target
  reach(): number;                                                   // the glaive's reach
  strike(g: Guard, o: Offender, d: number): void;                    // swing when the guard's timer is ready
  told(g: Guard, say: string): void;                                 // an overhead line
  /* MP-04-03b: creatures that are a threat to this guard's town within r of him (npcThreat; [] when nobody could see him), whether
     this one still is a foe he keeps after (alive, not hidden, not calmed), and his swing at it */
  threats(g: Guard, r: number): Beast[];
  beast(realmId: string, nid: number): Beast | null;
  strikeBeast(g: Guard, nid: number, d: number): void;
}

const LINES = {
  murderer: ['Murderer! You will hang!', 'There is the killer!'],
  criminal: ['Halt, criminal!', 'Stop in the name of the law!', 'You there! Halt!'],
  beast: ['Halt, beast!', 'For the town!', 'Stand back, I have it!'],
};

export class Watch {
  readonly list: Guard[] = [];
  stats = { engaged: 0, calls: 0, answered: 0, lost: 0, beasts: 0 };
  constructor(readonly realmId: string, readonly d: WatchData, readonly host: WatchHost, readonly walk: number) {
    for (const [x, y, town, name] of d.posts) {
      const g: Guard = { kind: 'guard', nid: host.nextNid(), realmId, s: { x, y, sect: 0 }, speed: 0, changed: false, cell: -1, slot: -1, post: { x, y }, town, name, foe: null, foeSeen: 0, scanAt: 0, sw: null, beast: 0 };
      this.list.push(g); host.place(g);
    }
  }
  /* the guard goes for o (npcEngage): the first time, his line overhead */
  engage(g: Guard, o: Offender): boolean {
    if (!inJur(this.d.jur[g.town], o.x, o.y)) return false;
    if (g.foe !== o.id) { this.stats.engaged++; const l = LINES[o.noto]; this.host.told(g, l[(g.nid + Math.floor(this.host.now())) % l.length]); }
    g.foe = o.id; g.beast = 0; g.foeSeen = this.host.now(); return true;
  }
  /* the guard goes for a creature (npcEngage on a creature): the first time, his line overhead */
  engageBeast(g: Guard, b: Beast): boolean {
    if (!inJur(this.d.jur[g.town], b.x, b.y)) return false;
    if (g.beast !== b.nid) { this.stats.beasts++; const l = LINES.beast; this.host.told(g, l[(g.nid + Math.floor(this.host.now())) % l.length]); }
    g.beast = b.nid; g.foe = null; g.foeSeen = this.host.now(); return true;
  }
  /* a cry for help at (x, y) against o (npcCallGuards): who answers. victimTown: the caller's town, when a townsperson cries */
  call(x: number, y: number, o: Offender, victimTown?: string | null): number {
    const wide = townAt(this.d, x, y) === WATCH.wideTown; let n = 0;
    const near = this.list.slice().sort((a, b) => Math.hypot(a.s.x - x, a.s.y - y) - Math.hypot(b.s.x - x, b.s.y - y));
    for (const g of near) {
      if (g.foe && g.foe !== o.id) { const f = this.host.offender(this.realmId, g.foe); if (f && Math.hypot(f.x - g.s.x, f.y - g.s.y) < WATCH.busy) continue; }   // already busy close by
      if (g.beast) { const b = this.host.beast(this.realmId, g.beast); if (b && Math.hypot(b.x - g.s.x, b.y - g.s.y) < WATCH.busy) continue; }   // or with a creature
      const d = Math.hypot(g.s.x - x, g.s.y - y), gw = wide && g.town === WATCH.wideTown;
      if (d > (gw ? this.d.wide : this.d.call) && !(victimTown === g.town && d < this.d.call * 1.6)) continue;
      if (!inJur(this.d.jur[g.town], o.x, o.y)) continue;
      if (gw && d > this.d.call && !this.clearLine(g.s.x, g.s.y, x, y)) continue;
      if (this.engage(g, o)) n++; if (n >= (gw ? 3 : 2)) break;
    }
    this.stats.calls++; if (n) this.stats.answered++; return n;
  }
  /* a straight walk between two points (abeerdoom-life.js ablClearLine) */
  private clearLine(ax: number, ay: number, bx: number, by: number) {
    const w = this.host.world(this.realmId), d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / .8);
    for (let i = 1; i < n; i++) if (!COL.canStand(w, ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false;
    return true;
  }
  step(dt: number) { for (const g of this.list) this.guardStep(g, dt); }
  private guardStep(g: Guard, dt: number) {
    const H = this.host, now = H.now(), x0 = g.s.x, y0 = g.s.y, s0 = g.s.sect, sp0 = g.speed, J = this.d.jur[g.town];
    if (!g.foe && !g.beast && now >= g.scanAt) {   // look for a fight to step into, twice a second: a creature first, then a grey or red
      g.scanAt = now + WATCH.scan; let bd = this.d.sight, beast: Beast | null = null, best: Offender | null = null;
      for (const b of H.threats(g, this.d.sight)) { const d = Math.hypot(b.x - g.s.x, b.y - g.s.y); if (d < bd && inJur(J, b.x, b.y) && H.los(this.realmId, g.s.x, g.s.y, b.x, b.y)) { bd = d; beast = b; } }
      if (beast) this.engageBeast(g, beast);
      else {
        for (const o of H.offenders(this.realmId, g.s.x, g.s.y, this.d.sight)) { const d = Math.hypot(o.x - g.s.x, o.y - g.s.y); if (d < bd && inJur(J, o.x, o.y) && H.los(this.realmId, g.s.x, g.s.y, o.x, o.y)) { bd = d; best = o; } }
        if (best) this.engage(g, best);
      }
    }
    g.speed = 0;
    if (g.foe || g.beast) {
      const o = g.foe ? H.offender(this.realmId, g.foe) : null, b = g.beast ? H.beast(this.realmId, g.beast) : null, at = o || b;
      const d = at ? Math.hypot(at.x - g.s.x, at.y - g.s.y) : Infinity;
      const lost = !at || !inJur(J, at.x, at.y, WATCH.letGo) || d > this.d.sight * WATCH.farMul;
      const sees = !!at && H.los(this.realmId, g.s.x, g.s.y, at.x, at.y);
      if (!lost && sees) g.foeSeen = now;
      if (lost || now - g.foeSeen > WATCH.unseen) { g.foe = null; g.beast = 0; this.stats.lost++; }
      else if (d > H.reach() * WATCH.reachMul || !sees) this.walkTo(g, at!.x, at!.y, dt);
      else { this.face(g, at!.x - g.s.x, at!.y - g.s.y); if (o) H.strike(g, o, d); else H.strikeBeast(g, b!.nid, d); }
    }
    if (!g.foe && !g.beast) {   // back to the post
      const d = Math.hypot(g.post.x - g.s.x, g.post.y - g.s.y);
      if (d > WATCH.home) {
        if (!H.seen(this.realmId, g.s.x, g.s.y) && !H.seen(this.realmId, g.post.x, g.post.y)) { g.s.x = g.post.x; g.s.y = g.post.y; }
        else this.walkTo(g, g.post.x, g.post.y, dt);
      }
    }
    g.changed = g.s.x !== x0 || g.s.y !== y0 || g.s.sect !== s0 || (g.speed === 0) !== (sp0 === 0);
    if (g.s.x !== x0 || g.s.y !== y0) H.place(g);
  }
  /* game.js allyStep: straight at the point at a walk, sliding sideways round what stands in the way */
  private walkTo(g: Guard, tx: number, ty: number, dt: number) {
    const dx = tx - g.s.x, dy = ty - g.s.y, l = Math.hypot(dx, dy); if (l < .05) return;
    const s = Math.min(l, this.walk * dt), w = this.host.world(this.realmId);
    let mv = COL.moveBy(w, g.s, dx / l * s, dy / l * s); if (mv < s * .3) mv += COL.moveBy(w, g.s, -dy / l * s, dx / l * s);
    g.speed = mv / Math.max(dt, 1e-6); this.face(g, dx, dy);
  }
  private face(g: Guard, dx: number, dy: number) { const l = Math.hypot(dx, dy) || 1; g.s.sect = MV.facing(g.s.sect, dx / l, dy / l) ?? g.s.sect; }
  payload(g: Guard) { const r = (v: number) => Math.round(v * 1000) / 1000; return { kind: 'guard', nid: g.nid, x: r(g.s.x), y: r(g.s.y), sect: g.s.sect, speed: r(g.speed), name: g.name, town: g.town }; }
}
