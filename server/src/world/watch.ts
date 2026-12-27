/* MP-04-03 — the town watch online (the PvP law, part 2; docs/design/PVP_LAW.md).
   The offline game's guards (src/npcfight.js guardFightTick, npcCallGuards; src/law.js lawGuardTarget) in every realm, for players:
     · every guard who fights offline stands at his post (server/data/resources.json `watch.posts`, exported from the game's own
       LIFE.npcs: Mynoc's wardens, Vespar's watch, Brackenwold's ranger, Moonglen's wardens, Abeerdoom's royal guards, watch and wardens);
     · a guard fights only a character the law makes a target (shared/law.js): grey (criminal) or red (murderer). He sees one within
       his sight (NPC_GUARD_SIGHT, 16 m) and line of sight, inside his own town's jurisdiction, and goes for it; twice a second he looks;
     · a cry brings them: a crime that a townsperson or a guard sees (LAW_WITNESS, 14 m), or a character saying "Guards!" overhead
       (game.js lawCallOut). The nearest answer first, two at most (three in Abeerdoom, whose watch hears a cry across the whole
       city, the bells carry it, but only a guard with a clear straight walk to the caller answers): npcCallGuards;
     · he walks straight at it (allyStep: SF.WALK, sliding round what stands in his way) and swings his glaive on his own swing timer,
       with the guard's fighting profile (NPC_FIGHT.guard: Swordsmanship 90, Tactics 90, Anatomy 70) through the one blow resolver
       (combat.ts characterSwing) against the character's own armour, parrying and wards;
     · he gives up when it dies, hides, leaves the realm, stops being a lawful target (the grey flag runs out), runs 12 m past the
       jurisdiction, more than 24 m away (not while he is on his way to a cry from farther off, `due`), or out of his sight for 6 s; then he walks back to his post (unseen, he is simply there).
   · creatures too (MP-04-03b, npcThreat): a creature fighting a character, a pet or a townsperson (stalking it, winding up or
     recovering from a blow), or one hostile to townsfolk within 5 m of the guard, inside his town and in his sight, is his foe
     before any grey or red; he only looks for one where a character could see him (nothing is fought for nobody).
   · Abeerdoom's shifts (MP-04-03c, src/abeerdoom-life.js ablGuardThink): the eight patrol guards, a day and a night one at each of
     four sites (castle gate, Crown Bridge, East Gate, Exchange Square). On shift (from 06:00 or 18:00 with his own seeded offset; the
     relief sets out 0.12 h early) a guard walks his site's round point by point (exported legs, the game's own search) and stands
     at each point 6 s by day, 11 s by night, plus his own pause; off shift he rests in the barracks or the Watch House. The relief
     walks from there to the post and stands 8 s before his first round; the old shift finishes his round to the post, waits there
     for the relief (handing over within 5 m: "Post is mine. Go and rest." / "All quiet at the …", heard by a character within
     16 m) or 150 s at most, and walks back to rest. They walk at the townsfolk's pace (SF.WALK × .55, lifeGo), opening a shut
     door in their way and closing it behind them; where nobody sees either end of a walk they are simply there (as the
     townsfolk, docs/server/TOWNSFOLK.md), so the hour alone says where they stand. A fight comes first, as for every guard;
     after it he walks straight back to the nearest point of the walk he was on and carries on.
   Differences from offline, on purpose: online guards are not targets (nobody can strike or kill one; the classic watch could not be
   fought either), so a creature he strikes does not turn on him (offline one often did) and keeps on whom it was after; and
   a shift guard on his way to the post walks to it and then starts his round there (offline he walked on to the route point his id
   picked, then round).
   Live state only, nothing saved: a restart puts every guard where the hour says (a fixed one at his post, a shift guard at a
   point of his round or at rest). */
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');

export type Post = [number, number, string, string];   // [x, y, town, name]
export interface Jur { c?: [number, number]; r?: number; box?: [number, number, number, number]; k?: number; holes?: [number, number, number, number][] }
/* MP-04-03c: Abeerdoom's patrol sites and shift guards (src/online.js onShiftSource). A site's legs[j] walks route[j] → route[j + 1]
   (cyclic); route[0] is the post where the shift changes. A shift: i, the guard's row in posts; k 0 day, 1 night; off, his seeded
   offset in hours; wp, the route point a resume puts him at; pause, seconds he adds at each point; rest, his spot off shift; out
   and back, the walks rest → post and post → rest. */
export interface WatchSite { id: string; n: string; route: [number, number][]; legs: [number, number][][] }
export interface WatchShift { i: number; site: number; k: number; off: number; wp: number; pause: number; rest: [number, number]; out: [number, number][]; back: [number, number][] }
export interface WatchData { posts: Post[]; jur: Record<string, Jur>; sight: number; call: number; wide: number; witness: number; day?: [number, number]; sites?: WatchSite[]; shifts?: WatchShift[] }

export const WATCH = {
  scan: .5,          // seconds between two looks for a grey or red in sight (guardFightTick)
  busy: 8,           // a guard already fighting this close to his foe does not answer a cry
  letGo: 12,         // metres past the jurisdiction before he lets a runaway go
  farMul: 1.5,       // and beyond sight × this
  unseen: 6,         // seconds out of his sight
  stairs: 20,        // seconds he keeps after a foe on another floor of a house: the walk to the stair and up it
  stairReach: .9,    // a stair is taken this close to its foot or its landing
  elbow: .8,         // metres two guards at one foe keep apart
  upstairs: 2,       // guards who come up to one floor at a cry
  upRange: 75,       // and from how far over the ground: a house has no clear line to a post, and the rounds leave the King's Rest a good way behind
  reachMul: .9,      // he swings once his foe is within the glaive's reach × this
  home: .3,          // back at his post
  wideTown: 'abeerdoom',
  cryGap: 6,         // seconds between two "Guards!" from one character (game.js lawCallOut)
};
/* MP-04-03c: Abeerdoom's shifts (src/abeerdoom-life.js ablOnShift, ablGuardThink; townlife.js lifeGo, lifeNight) */
export const SHIFT = {
  early: .12,        // game hours the relief sets out before his shift
  hours: 12,
  pace: .55,         // walking at SF.WALK × .55, as all town life (lifeGo)
  waitDay: 6, waitNight: 11,   // seconds at a point of the round, plus his own pause
  settle: 8,         // seconds the relief stands at the post before his first round
  handover: 5,       // the relief this close to the old shift, at the post: the handover
  atPost: 2.6,       // the old shift counts as at the post this close
  giveUp: 150,       // seconds the old shift waits for the relief at most
  hear: 16,          // a character this close hears the handover
  arrive: .35,       // a waypoint is reached this close
  doorReach: 1.4, doorClose: 2.2,   // a shut door this close in the way is opened, and closed this far past it (townsfolk.ts)
  stuckS: 1.5,       // no ground gained for this long: sidestep; six times: on to the next point
};
const nightAt = (h: number) => h >= 19 || h < 6;   // townlife.js lifeNight
const ablTo = (a: number, b: number) => ((b - a) % 24 + 24) % 24;
/* a shift guard's walk and where he is in his day: 'off' at rest, 'out' to the post, 'on' his round, 'hold' finishing the round to
   the post and waiting for the relief there, 'back' to rest */
export interface ShiftState {
  d: WatchShift; site: WatchSite; st: 'off' | 'out' | 'on' | 'hold' | 'back';
  wp: number;                        // on the round: the point he stands at or walks from
  path: [number, number][] | null; pi: number;   // the walk he is on and the point he walks to
  waitUntil: number; offAt: number; opened: number[]; prog: { t: number; d: number }; stuck: number; strayed: boolean;
  to?: [number, number] | null;      // 2026-12-17 (AI-03): back from a fight, the point of his walk he makes for first
}
/* 2026-12-17 (AI-03): a guard's way to his foe or back to his post. He walks straight while that gains ground; a window of
   GNAV.window s gaining less than GNAV.gain m (a fence, a stall, a corner) routes him on a tile path (the townsfolk's ground, every
   ordinary door open as he comes to it, never outside his jurisdiction plus WATCH.letGo, never through a house). The path is planned
   again when his foe has moved GNAV.moved m from its end (at most once every GNAV.replan s) and the line is looked at every
   GNAV.recheck s: once it is clear and in sight he goes straight again. Bounded CPU: a realm starts at most GNAV.perTick searches a
   tick, each of at most GNAV.nodes nodes, and its guards' searches share GNAV.tickNodes nodes and GNAV.tickMs ms a tick, in slices
   (a search over ground nobody has crossed yet runs over a few ticks instead of spiking one). He never jumps while anyone can see him. */
export const GNAV = { window: 1, gain: .3, moved: 2, replan: 1, recheck: .25, retry: 2, perTick: 2, pad: 16, nodes: 4000, tickNodes: 500, tickMs: .4, slice: 48 };
/* a route search under way (world.ts guardRoute): sliced; once found, path holds the smoothed way, tile centres, the goal last */
export interface RouteSearch { status: string; expanded: number; path: [number, number][] | null; step(n: number): string }
export interface GuardNav { path: [number, number][] | null; wi: number; gx: number; gy: number; planAt: number; checkAt: number; route: boolean; prog: { t: number; d: number } | null; opened: number[]; search?: RouteSearch; sx?: number; sy?: number }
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
  due?: number;    // called to an upper floor: until then he is on his way there, however far off and out of sight the foe still is
  beast: number;   // MP-04-03b: the creature (nid) he is fighting, 0: none; never both a foe and a beast
  sh?: ShiftState;   // MP-04-03c: an Abeerdoom shift guard
  bs?: string;       // BW-07: a guard hired by a side of the banner war ('o' or 'p'): its foes are that side's enemies
  nav?: GuardNav;   // 2026-12-17 (AI-03): his way round what stands between him and his foe or his post (never saved)
  hp?: number; max?: number;   // BW-07: a hired guard's hit points (the side's enemies may slay one; the town watch cannot be harmed)
}
/* what everyone in view is told of a guard */
export function guardPayload(g: Guard) { const r = (v: number) => Math.round(v * 1000) / 1000; return { kind: 'guard', nid: g.nid, x: r(g.s.x), y: r(g.s.y), sect: g.s.sect, speed: r(g.speed), name: g.name, town: g.town, ...(g.bs ? { bs: g.bs, hp: Math.ceil(g.hp ?? 1), max: g.max ?? 1 } : {}) }; }
/* a creature a guard may fight: where it stands */
export interface Beast { nid: number; x: number; y: number }
/* a character a guard may fight now: alive, seen, in the guard's realm, grey or red */
export interface Offender { id: string; nid: number; x: number; y: number; noto: 'criminal' | 'murderer' }
/* 2026-12-27: an upper floor of a house: the foot of its stair on the ground, the landing at its top and the floor's box, in a sealed
   pocket of the map (src/storeys.js). The watch counts it as the ground it stands over: a guard comes up the stair and goes down again */
export interface Floor { foot: [number, number]; landing: [number, number]; box: [number, number, number, number] }
export interface WatchHost {
  now(): number;
  world(realmId: string): COL.World;
  nextNid(): number;
  place(g: Guard): void;
  floors?(): Floor[];                                              // the upper floors of the towns' houses (townsfolk.json storeys); none: there are none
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
  /* MP-04-03c: the world clock's hour (null: no clock, the shift guards stand their posts), a character within r of the point, and a
     door opened or closed by a guard (false: refused) */
  hour?(): number | null;
  hears?(realmId: string, x: number, y: number, r: number): boolean;
  door?(realmId: string, i: number, open: boolean, g: Guard): boolean;
  /* 2026-12-17 (AI-03): a search for a tile path from (sx, sy) to (gx, gy) over ground where ok(x, y) holds (a tile's corner, its
     centre + .5), within a box padded by pad, at most nodes searched, run in slices by its step. Without it a guard walks straight. */
  route?(realmId: string, sx: number, sy: number, gx: number, gy: number, ok: (x: number, y: number) => boolean, pad: number, nodes: number): RouteSearch | null;
}

const LINES = {
  murderer: ['Murderer! You will hang!', 'There is the killer!'],
  criminal: ['Halt, criminal!', 'Stop in the name of the law!', 'You there! Halt!'],
  beast: ['Halt, beast!', 'For the town!', 'Stand back, I have it!'],
};

export class Watch {
  readonly list: Guard[] = [];
  stats = { engaged: 0, calls: 0, answered: 0, lost: 0, beasts: 0, handovers: 0, relieved: 0, rounds: 0, jumps: 0, doors: 0,
    /* 2026-12-17 (AI-03): routes planned, plans that found no way, plans put off to a later tick (the realm's budget), windows without ground gained */
    stairs: 0, routes: 0, noRoute: 0, deferred: 0, stalls: 0 };
  private plans = 0; private left = 0; private until = 0;   // searches started this tick (GNAV.perTick), and what is left of its budget
  constructor(readonly realmId: string, readonly d: WatchData, readonly host: WatchHost, readonly walk: number) {
    this.floors = host.floors ? host.floors() : [];
    const shiftOf = new Map<number, WatchShift>(), h = host.hour ? host.hour() : null;
    if (h !== null && d.sites && d.shifts) for (const sh of d.shifts) if (d.sites[sh.site] && d.posts[sh.i]) shiftOf.set(sh.i, sh);
    d.posts.forEach(([x, y, town, name], i) => {
      const g: Guard = { kind: 'guard', nid: host.nextNid(), realmId, s: { x, y, sect: 0 }, speed: 0, changed: false, cell: -1, slot: -1, post: { x, y }, town, name, foe: null, foeSeen: 0, scanAt: 0, sw: null, beast: 0 };
      const sh = shiftOf.get(i); if (sh) this.resume(g, sh, h!);
      this.list.push(g); host.place(g);
    });
  }
  private readonly floors: Floor[];
  private floorAt(x: number, y: number): Floor | null { for (const f of this.floors) if (x >= f.box[0] && x < f.box[2] && y >= f.box[1] && y < f.box[3]) return f; return null; }
  /* the point on the ground a point stands for: upstairs, the foot of that floor's stair */
  private ground(x: number, y: number): [number, number] { const f = this.floors.length ? this.floorAt(x, y) : null; return f ? f.foot : [x, y]; }
  /* the town whose watch answers for this point, upper floors with it, or null */
  townOf(x: number, y: number): string | null { const [gx, gy] = this.ground(x, y); return townAt(this.d, gx, gy); }
  private within(town: string, x: number, y: number, slack = 0) { const [gx, gy] = this.ground(x, y); return inJur(this.d.jur[town], gx, gy, slack); }
  /* metres over the ground between two points, whatever floors they are on */
  private apart(ax: number, ay: number, bx: number, by: number) { if (this.floorAt(ax, ay) === this.floorAt(bx, by)) return Math.hypot(ax - bx, ay - by); const a = this.ground(ax, ay), b = this.ground(bx, by); return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  /* ablResume: on shift, at the route point his id picks; off, at rest. Nothing saved: the hour alone says where he is */
  private resume(g: Guard, d: WatchShift, h: number) {
    const site = this.d.sites![d.site], on = this.onShift(d, h), n = site.route.length, wp = d.wp % n;
    g.sh = { d, site, st: on ? 'on' : 'off', wp, path: null, pi: 0, waitUntil: 0, offAt: 0, opened: [], prog: { t: 0, d: Infinity }, stuck: 0, strayed: false };
    const [x, y] = on ? site.route[wp] : d.rest; g.s.x = x; g.s.y = y; g.post = { x: site.route[0][0], y: site.route[0][1] };
  }
  /* ablOnShift: is this guard's shift due to be at the post at hour h? */
  onShift(d: WatchShift, h: number) { const day = this.d.day || [6, 18]; return ablTo(day[d.k] + d.off - SHIFT.early, h) < SHIFT.hours; }
  /* the guard goes for o (npcEngage): the first time, his line overhead */
  engage(g: Guard, o: Offender): boolean {
    if (!this.within(g.town, o.x, o.y)) return false;
    if (g.foe !== o.id) { this.stats.engaged++; const l = LINES[o.noto]; this.host.told(g, l[(g.nid + Math.floor(this.host.now())) % l.length]); }
    if (g.foe !== o.id) g.due = undefined;
    g.foe = o.id; g.beast = 0; g.foeSeen = this.host.now(); return true;
  }
  /* the guard goes for a creature (npcEngage on a creature): the first time, his line overhead */
  engageBeast(g: Guard, b: Beast): boolean {
    if (!this.within(g.town, b.x, b.y)) return false;
    if (g.beast !== b.nid) { this.stats.beasts++; const l = LINES.beast; this.host.told(g, l[(g.nid + Math.floor(this.host.now())) % l.length]); }
    if (g.beast !== b.nid) g.due = undefined;
    g.beast = b.nid; g.foe = null; g.foeSeen = this.host.now(); return true;
  }
  /* a cry for help at (x, y) against o (npcCallGuards): who answers. victimTown: the caller's town, when a townsperson cries */
  call(x: number, y: number, o: Offender, victimTown?: string | null): number {
    const up = !!this.floorAt(x, y) || !!this.floorAt(o.x, o.y); [x, y] = this.ground(x, y);   // a cry from upstairs is heard at the foot of the stair
    const wide = townAt(this.d, x, y) === WATCH.wideTown, off = (g: Guard) => { const [gx, gy] = this.ground(g.s.x, g.s.y); return Math.hypot(gx - x, gy - y); }; let n = 0;
    const near = this.list.slice().sort((a, b) => off(a) - off(b));
    for (const g of near) {
      if (g.foe && g.foe !== o.id) { const f = this.host.offender(this.realmId, g.foe); if (f && Math.hypot(f.x - g.s.x, f.y - g.s.y) < WATCH.busy) continue; }   // already busy close by
      if (g.beast) { const b = this.host.beast(this.realmId, g.beast); if (b && Math.hypot(b.x - g.s.x, b.y - g.s.y) < WATCH.busy) continue; }   // or with a creature
      const d = off(g), gw = wide && g.town === WATCH.wideTown;
      if (d > (up ? WATCH.upRange : gw ? this.d.wide : this.d.call) && !(victimTown === g.town && d < this.d.call * 1.6)) continue;
      if (!this.within(g.town, o.x, o.y)) continue;
      if (gw && !up && d > this.d.call && !this.clearLine(g.s.x, g.s.y, x, y)) continue;
      if (this.engage(g, o)) { n++; if (up || d > this.d.sight) g.due = this.host.now() + d / this.walk * 2 + WATCH.stairs; } if (n >= (up ? WATCH.upstairs : gw ? 3 : 2)) break;
    }
    this.stats.calls++; if (n) this.stats.answered++; return n;
  }
  /* 2026-12-17: a body's straight walk between two points, sampled every sixth of a metre (townsfolk.ts Ground.free) on the realm's ground as it stands */
  private freeLine(ax: number, ay: number, bx: number, by: number) {
    const w = this.host.world(this.realmId), n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 6));
    for (let i = 1; i <= n; i++) if (!COL.canStand(w, ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false;
    return true;
  }
  /* a straight walk between two points (abeerdoom-life.js ablClearLine) */
  private clearLine(ax: number, ay: number, bx: number, by: number) {
    const w = this.host.world(this.realmId), d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / .8);
    for (let i = 1; i < n; i++) if (!COL.canStand(w, ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false;
    return true;
  }
  step(dt: number) { this.plans = 0; this.left = GNAV.tickNodes; this.until = performance.now() + GNAV.tickMs; for (const g of this.list) this.guardStep(g, dt); }
  private guardStep(g: Guard, dt: number) {
    const H = this.host, now = H.now(), x0 = g.s.x, y0 = g.s.y, s0 = g.s.sect, sp0 = g.speed;
    if (!g.foe && !g.beast && now >= g.scanAt) {   // look for a fight to step into, twice a second: a creature first, then a grey or red
      g.scanAt = now + WATCH.scan; let bd = this.d.sight, beast: Beast | null = null, best: Offender | null = null;
      for (const b of H.threats(g, this.d.sight)) { const d = Math.hypot(b.x - g.s.x, b.y - g.s.y); if (d < bd && this.within(g.town, b.x, b.y) && H.los(this.realmId, g.s.x, g.s.y, b.x, b.y)) { bd = d; beast = b; } }
      if (beast) this.engageBeast(g, beast);
      else {
        for (const o of H.offenders(this.realmId, g.s.x, g.s.y, this.d.sight)) { const d = Math.hypot(o.x - g.s.x, o.y - g.s.y); if (d < bd && this.within(g.town, o.x, o.y) && H.los(this.realmId, g.s.x, g.s.y, o.x, o.y)) { bd = d; best = o; } }
        if (best) this.engage(g, best);
      }
    }
    g.speed = 0;
    if (g.foe || g.beast) {
      if (g.sh) g.sh.strayed = true;   // off his walk: back to it after the fight
      const o = g.foe ? H.offender(this.realmId, g.foe) : null, b = g.beast ? H.beast(this.realmId, g.beast) : null, at = o || b;
      const same = !!at && this.floorAt(at.x, at.y) === this.floorAt(g.s.x, g.s.y), d = at ? this.apart(at.x, at.y, g.s.x, g.s.y) : Infinity;
      const coming = g.due !== undefined && now < g.due, lost = !at || !this.within(g.town, at.x, at.y, WATCH.letGo) || (!coming && d > this.d.sight * WATCH.farMul);
      const sees = !!at && same && H.los(this.realmId, g.s.x, g.s.y, at.x, at.y);
      if (!lost && sees) { g.foeSeen = now; if (d <= this.d.sight) g.due = undefined; }   // 2026-12-27: down a long street he sees his man well before he is there, and used to give up on the spot
      if (lost || (!coming && now - g.foeSeen > (same ? WATCH.unseen : WATCH.stairs))) { g.foe = null; g.beast = 0; g.due = undefined; this.navDone(g); this.stats.lost++; }
      else if (d > H.reach() * WATCH.reachMul || !sees) this.navTo(g, at!.x, at!.y, dt);
      else {
        /* two guards at one foe: the later one steps round him, so they do not stand inside each other */
        if (this.list.some(q => q !== g && q.nid < g.nid && (q.foe || q.beast) && Math.hypot(q.s.x - g.s.x, q.s.y - g.s.y) < WATCH.elbow)) { const k = this.walk * .5 * dt / (d || 1), w = H.world(this.realmId), mv = COL.moveBy(w, g.s, -(at!.y - g.s.y) * k, (at!.x - g.s.x) * k); g.speed = mv / Math.max(dt, 1e-6); }
        this.face(g, at!.x - g.s.x, at!.y - g.s.y); if (o) H.strike(g, o, d); else H.strikeBeast(g, b!.nid, d); }
    }
    if (!g.foe && !g.beast && g.sh) this.shiftStep(g, g.sh, dt);
    else if (!g.foe && !g.beast) {   // back to the post
      const d = Math.hypot(g.post.x - g.s.x, g.post.y - g.s.y);
      if (d > WATCH.home) {
        if (!H.seen(this.realmId, g.s.x, g.s.y) && !H.seen(this.realmId, g.post.x, g.post.y)) { g.s.x = g.post.x; g.s.y = g.post.y; this.navDone(g); }
        else this.navTo(g, g.post.x, g.post.y, dt);
      } else if (g.nav) this.navDone(g);
    }
    g.changed = g.s.x !== x0 || g.s.y !== y0 || g.s.sect !== s0 || (g.speed === 0) !== (sp0 === 0);
    if (g.s.x !== x0 || g.s.y !== y0) H.place(g);
  }
  /* ---------- MP-04-03c: a shift guard's day (src/abeerdoom-life.js ablGuardThink) ---------- */
  private shiftStep(g: Guard, S: ShiftState, dt: number) {
    const H = this.host, now = H.now(), h = H.hour ? H.hour() : null; if (h === null) return;
    const on = this.onShift(S.d, h), route = S.site.route, n = route.length;
    if (S.strayed) { S.strayed = false; if (S.path) this.rejoin(g, S); else { if (S.st === 'off' || S.st === 'back') this.begin(g, S, 'back', [[g.s.x, g.s.y], S.d.rest]); else this.begin(g, S, S.st, [[g.s.x, g.s.y], route[S.st === 'out' ? 0 : S.wp]]); if (S.path) S.to = S.path[1]; } }
    if (S.to) {   // 2026-12-17 (AI-03): back from a fight to his walk, round what stands in the way (the walk's own legs are the game's search)
      const [tx, ty] = S.to;
      if (Math.hypot(tx - g.s.x, ty - g.s.y) < SHIFT.arrive * 2 || (!H.seen(this.realmId, g.s.x, g.s.y) && !H.seen(this.realmId, tx, ty))) { S.to = null; this.navDone(g); }
      else { this.navTo(g, tx, ty, dt); return; }
    }
    if (S.path && !this.follow(g, S, dt)) return;   // still walking
    switch (S.st) {
      case 'off': if (on) this.begin(g, S, 'out', S.d.out); return;
      case 'back': S.st = 'off'; return;
      case 'out': S.st = 'on'; S.wp = 0; S.waitUntil = now + SHIFT.settle; return;   // at the post: a few seconds before the first round
      case 'on': {
        if (!on) { S.st = 'hold'; S.offAt = now; S.waitUntil = 0; return; }
        if (!S.waitUntil) { S.waitUntil = now + (nightAt(h) ? SHIFT.waitNight : SHIFT.waitDay) + S.d.pause; return; }   // just arrived at a point
        if (now < S.waitUntil) return;
        const j = S.wp; S.wp = (j + 1) % n; if (!S.wp) this.stats.rounds++;
        this.begin(g, S, 'on', S.site.legs[j]); return;
      }
      case 'hold': {
        if (S.wp !== 0) { const j = S.wp; S.wp = (j + 1) % n; this.begin(g, S, 'hold', S.site.legs[j]); return; }   // on along the round to the post
        const P = route[0], atPost = Math.hypot(P[0] - g.s.x, P[1] - g.s.y) < SHIFT.atPost;
        const rel = this.list.find(o => o !== g && o.sh && o.sh.site === S.site && o.sh.st === 'on' && !o.sh.path && this.onShift(o.sh.d, h) && Math.hypot(o.s.x - g.s.x, o.s.y - g.s.y) < SHIFT.handover);
        if (rel && atPost) {
          this.stats.handovers++;
          if (H.hears && H.hears(this.realmId, g.s.x, g.s.y, SHIFT.hear)) { H.told(rel, 'Post is mine. Go and rest.'); H.told(g, 'All quiet at the ' + S.site.n + '.'); }
          this.begin(g, S, 'back', S.d.back); return;
        }
        if (now - S.offAt > SHIFT.giveUp) { this.stats.relieved++; this.begin(g, S, 'back', S.d.back); return; }
        if (!atPost) this.begin(g, S, 'hold', [[g.s.x, g.s.y], P]);
        return;
      }
    }
  }
  /* set out on a walk (its first point is where it starts); where nobody sees him or its end, he is simply there */
  private begin(g: Guard, S: ShiftState, st: ShiftState['st'], path: [number, number][]) {
    S.st = st; S.waitUntil = 0; const end = path[path.length - 1];
    if (!this.host.seen(this.realmId, g.s.x, g.s.y) && !this.host.seen(this.realmId, end[0], end[1])) { this.jump(g, S, end); return; }
    S.path = path; S.pi = 1; S.stuck = 0; S.prog = { t: this.host.now(), d: Infinity };
  }
  private jump(g: Guard, S: ShiftState, p: [number, number]) {
    S.path = null; this.stats.jumps++; g.s.x = p[0]; g.s.y = p[1]; this.closeDoors(g, S, 0);
  }
  /* after a fight: straight back to the nearest point of the walk he was on, then on along it */
  private rejoin(g: Guard, S: ShiftState) {
    const p = S.path!, [gx, gy] = this.ground(g.s.x, g.s.y); let best = p.length - 1, bd = Infinity;
    for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - gx, p[i][1] - gy); if (d < bd) { bd = d; best = i; } }
    S.path = ([[g.s.x, g.s.y]] as [number, number][]).concat(p.slice(best)); S.pi = 1; S.stuck = 0; S.prog = { t: this.host.now(), d: Infinity };
    S.to = p[best];   // 2026-12-17 (AI-03): to that point by navTo, round whatever stands between
  }
  /* ---------- 2026-12-17 (AI-03): a guard's way round what stands in it (GNAV) ---------- */
  /* a search for a tile path for this guard to (tx, ty): inside his jurisdiction (plus letGo), over ground he can stand on now or an
     ordinary door; null when there is no searching here or the realm has started this tick's searches (counted in .deferred) */
  private plan(g: Guard, tx: number, ty: number): RouteSearch | null {
    const H = this.host; if (!H.route) return null;
    if (this.plans >= GNAV.perTick) { this.stats.deferred++; return null; }
    this.plans++; this.stats.routes++;
    const w = H.world(this.realmId), J = this.d.jur[g.town], doors: number[][] = [], cx0 = (g.s.x + tx) / 2, cy0 = (g.s.y + ty) / 2, hx = Math.abs(tx - g.s.x) / 2 + GNAV.pad + 2, hy = Math.abs(ty - g.s.y) / 2 + GNAV.pad + 2;
    for (const d of w.doors) { const [mx, my] = COL.doorMid(d); if (Math.abs(mx - cx0) < hx && Math.abs(my - cy0) < hy) doors.push([mx, my]); }
    const ok = (x: number, y: number) => { const cx = x + .5, cy = y + .5; if (J && !this.within(g.town, cx, cy, WATCH.letGo)) return false;
      if (COL.canStand(w, cx, cy)) return true; for (const [mx, my] of doors) if (Math.abs(mx - cx) < 1.2 && Math.abs(my - cy) < 1.2) return true; return false; };
    return H.route(this.realmId, g.s.x, g.s.y, tx, ty, ok, GNAV.pad, GNAV.nodes);
  }
  private navDone(g: Guard) { if (g.nav && g.nav.opened.length) this.closeDoors(g, g.nav, 0); g.nav = undefined; }   // a search under way is dropped with it
  /* one tick toward (tx, ty): straight while it gains ground, else on a route; an ordinary shut door in his way is opened */
  private navTo(g: Guard, tx: number, ty: number, dt: number) {
    if (this.floors.length) {   // on another floor: to the stair first, down from the floor he is on, then up to the one he makes for
      const a = this.floorAt(g.s.x, g.s.y), b = this.floorAt(tx, ty);
      if (a !== b) { const [from, to] = a ? [a.landing, a.foot] : [b!.foot, b!.landing];
        if (Math.hypot(from[0] - g.s.x, from[1] - g.s.y) <= WATCH.stairReach) { this.navDone(g); this.stats.stairs++; g.s.x = to[0]; g.s.y = to[1]; return; }
        [tx, ty] = from; }
    }
    const H = this.host, now = H.now(), N = g.nav || (g.nav = { path: null, wi: 1, gx: tx, gy: ty, planAt: 0, checkAt: 0, route: false, prog: null, opened: [] });
    const dd = Math.hypot(tx - g.s.x, ty - g.s.y);
    if (!N.prog || now - N.prog.t > GNAV.window * 3) N.prog = { t: now, d: dd };   // a fresh walk
    else if (now - N.prog.t >= GNAV.window) {
      if (!(dd < N.prog.d - GNAV.gain)) { this.stats.stalls++; if (!N.route) { N.route = true; N.planAt = 0; } else { N.path = null; N.planAt = Math.min(N.planAt, now); } }   // on a route and still nothing gained: plan again from where he stands
      N.prog = { t: now, d: dd };
    }
    if (N.route && now >= N.checkAt) { N.checkAt = now + GNAV.recheck; if (this.freeLine(g.s.x, g.s.y, tx, ty) && H.los(this.realmId, g.s.x, g.s.y, tx, ty)) { N.route = false; N.path = null; } }   // the line is clear again: straight
    if (N.route && !N.search && now >= N.planAt && (!N.path || Math.hypot(N.gx - tx, N.gy - ty) > GNAV.moved)) {
      const before = this.stats.deferred, S = this.plan(g, tx, ty);
      if (S) { N.search = S; N.gx = tx; N.gy = ty; N.planAt = now + GNAV.replan; }
      else if (this.stats.deferred === before) N.planAt = now + GNAV.retry;   // no searching here: try again in a while
    }
    if (N.search) {   // its slices, from the realm's budget for this tick; the old route (if any) is walked meanwhile
      const S = N.search; let st = S.status;
      while (st === 'running' && this.left > 0 && performance.now() < this.until) { const e0 = S.expanded; st = S.step(Math.min(GNAV.slice, this.left)); this.left -= Math.max(1, S.expanded - e0); }
      if (st !== 'running') { N.search = undefined;
        if (st === 'found' && S.path) { const p = S.path; N.path = p; N.wi = p.length > 1 && this.freeLine(g.s.x, g.s.y, p[1][0], p[1][1]) ? 1 : 0; }
        else { this.stats.noRoute++; N.planAt = now + GNAV.retry; } }
    }
    let wx = tx, wy = ty;
    if (N.route && N.path) {
      const P = N.path;
      while (N.wi < P.length - 1) { const l = Math.hypot(P[N.wi][0] - g.s.x, P[N.wi][1] - g.s.y); if (l < .06 || (l < 1 && this.freeLine(g.s.x, g.s.y, P[N.wi + 1][0], P[N.wi + 1][1]))) N.wi++; else break; }   // no cutting a corner he cannot walk: he takes the last centimetres to the point itself (2026-12-27: turning a foot early he stood against the wall beside a house's doorway for good)
      const last = P[P.length - 1];
      if (N.wi >= P.length - 1 && Math.hypot(last[0] - g.s.x, last[1] - g.s.y) < SHIFT.arrive) { N.path = null; N.route = false; }
      else [wx, wy] = P[Math.min(N.wi, P.length - 1)];
    }
    this.walkTo(g, wx, wy, dt, N);
    if (N.opened.length) this.closeDoors(g, N, SHIFT.doorClose);
  }
  /* one tick along the walk: true once he is at its end */
  private follow(g: Guard, S: ShiftState, dt: number): boolean {
    const H = this.host, path = S.path!, end = path[path.length - 1];
    if (!H.seen(this.realmId, g.s.x, g.s.y) && !H.seen(this.realmId, end[0], end[1])) { this.jump(g, S, end); return true; }   // nobody sees: there
    let [tx, ty] = path[S.pi], l = Math.hypot(tx - g.s.x, ty - g.s.y);
    while (l < SHIFT.arrive) { if (S.pi >= path.length - 1) { S.path = null; this.closeDoors(g, S, SHIFT.doorClose); return true; } S.pi++; [tx, ty] = path[S.pi]; l = Math.hypot(tx - g.s.x, ty - g.s.y); }
    const w = H.world(this.realmId), sp = Math.min(l, this.walk * SHIFT.pace * dt), dx = tx - g.s.x, dy = ty - g.s.y, x0 = g.s.x, y0 = g.s.y;
    let mv = COL.moveBy(w, g.s, dx / l * sp, dy / l * sp);
    if (mv < sp * .3) {
      const di = this.shutDoorNear(w, g); if (di >= 0 && H.door && H.door(this.realmId, di, true, g)) { S.opened.push(di); this.stats.doors++; return false; }
      const side = S.stuck % 2 ? 1 : -1; mv += COL.moveBy(w, g.s, -side * dy / l * sp, side * dx / l * sp);
    }
    g.speed = Math.hypot(g.s.x - x0, g.s.y - y0) / Math.max(dt, 1e-6); this.face(g, dx, dy);
    if (S.opened.length) this.closeDoors(g, S, SHIFT.doorClose);
    const now = H.now(), dw = Math.hypot(tx - g.s.x, ty - g.s.y);
    if (now - S.prog.t >= SHIFT.stuckS) {
      if (!(dw < S.prog.d - .3)) { S.stuck++; S.prog.t = now; if (S.stuck >= 6) { S.stuck = 0; S.prog.d = Infinity; if (S.pi < path.length - 1) S.pi++; else { S.path = null; return true; } } }   // wedged: on to the next point, or call the walk done
      else { S.stuck = 0; S.prog = { t: now, d: dw }; }
    }
    return false;
  }
  private shutDoorNear(w: COL.World, g: Guard) {
    let best = -1, bd = SHIFT.doorReach;
    for (let i = 0; i < w.doors.length; i++) { if (COL.doorOpen(w, i)) continue; const [mx, my] = COL.doorMid(w.doors[i]); const d = Math.hypot(mx - g.s.x, my - g.s.y); if (d < bd) { bd = d; best = i; } }
    return best;
  }
  /* close the doors he opened once he is minD past them (the host refuses while anyone stands in the doorway) */
  private closeDoors(g: Guard, S: { opened: number[] }, minD: number) {
    if (!S.opened.length) return; const w = this.host.world(this.realmId);
    for (let k = S.opened.length - 1; k >= 0; k--) {
      const i = S.opened[k], [mx, my] = COL.doorMid(w.doors[i]); if (Math.hypot(mx - g.s.x, my - g.s.y) <= minD) continue;
      if (!COL.doorOpen(w, i) || !this.host.door || this.host.door(this.realmId, i, false, g)) S.opened.splice(k, 1);
    }
  }
  /* game.js allyStep: straight at the point at a walk, sliding sideways round what stands in the way */
  private walkTo(g: Guard, tx: number, ty: number, dt: number, N?: GuardNav) {
    const dx = tx - g.s.x, dy = ty - g.s.y, l = Math.hypot(dx, dy); if (l < .05) return;
    const s = Math.min(l, this.walk * dt), w = this.host.world(this.realmId);
    let mv = COL.moveBy(w, g.s, dx / l * s, dy / l * s);
    if (mv < s * .3 && N && this.host.door) {   // 2026-12-17 (AI-03): an ordinary shut door in his way: he opens it, as on his rounds
      const di = this.shutDoorNear(w, g); if (di >= 0 && this.host.door(this.realmId, di, true, g)) { N.opened.push(di); this.stats.doors++; g.speed = 0; this.face(g, dx, dy); return; } }
    if (mv < s * .3) mv += COL.moveBy(w, g.s, -dy / l * s, dx / l * s);
    g.speed = mv / Math.max(dt, 1e-6); this.face(g, dx, dy);
  }
  private face(g: Guard, dx: number, dy: number) { const l = Math.hypot(dx, dy) || 1; g.s.sect = MV.facing(g.s.sect, dx / l, dy / l) ?? g.s.sect; }
  payload(g: Guard) { return guardPayload(g); }
}
