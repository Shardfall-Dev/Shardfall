/* Living World part 2 online — random encounters, travelling bards and town criers (docs/design/LIVING_WORLD_2.md).
   The offline game's src/roadlife.js in every realm, on the same shared rules (shared/roadlife.js, SF_ROADLIFE) and the same exported
   data (server/data/townsfolk.json roadlife: the bards' venues and roads, each town's crier's post, market and shrine, the encounter grid):
     · bards: where a bard is follows from the world clock alone (RL.bardAt on absolute game hours), playing at a venue or walking the
       road to the next, so a bard is where the offline game would put it at that hour, with or without anyone watching. Playing, with
       a character in earshot, a line overhead every RL.BARD_EVERY seconds (folk { say });
     · criers: one at each town's market, a call every RL.CRY.every seconds with someone in earshot (RL.crierLine): the hour, the realm's
       news (Roadlife.news, fed by the world: a raid on the merchant, a camp cleared, a boss slain, a guild war, a murder report, beasts
       or brigands met on a road), a ship due in port, or a line of the town's own;
     · encounters: once a second every living character on wild ground (the cell's code in the grid, not protected, not in a pocket)
       rolls its cell for the current slot (RL.encRoll: a hash of cell and slot, no dice stream), once per cell and slot in the realm.
       People (pilgrims, a pedlar, a lost traveller) are folk who walk to the nearest town's shrine or market on a tile path (the
       townsfolk's search and ground, RoadNav; 2026-12-14: walking straight with a sidestep, RL.stepToward, they pinned themselves
       against Abeerdoom's cemetery fence and any wall between them and the goal), saying their lines in earshot; herds, packs and brigands are creatures of the enc:<type> spawners
       (server/data/population.json, never filling by themselves, never saved). An encounter lasts RL.ENC.life seconds and goes once
       nobody can see it (a beast still hunting someone stays until it is done).
   Nothing is saved: the bards follow the clock, the news and the passers-by are the session's (rule 7 of docs/server/LIVING_WORLD.md
   leaves out what a restart may simply drop). */
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import RL = require('../../../shared/roadlife');
import { newSearch } from './gridsearch';   // SIM.newSearch node for node, cheaper (2026-12-23: the townsfolk had it, the passers-by did not)
import { newFolk, smooth, crowdDir, type Folk, type FolkData, type Spot, type Ground, type NearFn } from './townsfolk';
import type { SimApi, SimSearch } from '../../../shared/game-rules-adapter';
import type { Creature } from './creatures';
import type { Rescue } from './rescue';
import type { Witness } from './witness';

export interface RoadTown { n: string; market: Spot; shrine: Spot; crier: Spot | null }
export interface RoadlifeData { version: string; venues: Record<string, Spot | null>; roads: Record<string, Spot[]>; towns: Record<string, RoadTown>; wild: [string, number, number][]; grid: { w: number; h: number; cell: number; codes: number[] } }
export interface RoadChar { nid: number; x: number; y: number; ghost: boolean }
export interface RoadHost {
  now(): number; hour(): number; day(): number;
  world(realmId: string): COL.World;
  nextNid(): number; place(f: Folk): void; unplace(f: Folk): void;
  told(f: Folk, say?: string, saw?: boolean): void;   // saw: the line is something they saw (witness.ts)
  hears(realmId: string, x: number, y: number, r: number): boolean;
  seen(realmId: string, x: number, y: number): boolean;
  chars(realmId: string): RoadChar[];
  wild(realmId: string, x: number, y: number): boolean;   // open land: not protected ground, not a sealed pocket
  spawn?(realmId: string, type: string, x: number, y: number): Creature | null;
  banish?(realmId: string, c: Creature): void;
  shout?(realmId: string, c: Creature, text: string): void;   // a creature's line overhead (the raids' say)
  names?(): Record<string, string>;   // species' names (the news of a pack)
  near?: NearFn;                      // 2026-12-14: bodies near a point (crowd steering, townsfolk.ts crowdDir)
}
export const ROAD = { budget: 1500, budgetMs: .5, slice: 48, retryS: 8, tries: 3, arrive: .35, there: 1.2, stuckS: 1.5, maxNodes: 120000, bigNodes: 400000, pad: 40, bigPad: 130,   // the passers-by's walk (RoadNav)
  walk: .45, seenR: 30, farR: 90, cap: 3, bardHear: 16, leaveEvery: 10, aroundR: 60 };   // leaveEvery: ticks between an old encounter's leave tests; aroundR: an encounter this near a character is one of its ROAD.cap
const r2 = (v: number) => Math.round(v * 100) / 100;

/* the exported data: ours, but a hand edit or a bad export must stop the boot, not walk a bard into the sea */
export function checkRoadlife(d: any): RoadlifeData | null {
  if (d === undefined || d === null) return null;
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v), spot = (p: unknown) => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]);
  if (typeof d !== 'object' || !d.venues || !d.roads || !d.towns || !d.grid) throw new Error('townsfolk.json: bad roadlife');
  for (const b of RL.BARDS) {
    if (b.stops.some(s => !d.venues[s[0]])) continue;   // a bard whose town this world does not have
    b.stops.forEach((s, i) => { const r = d.roads[RL.roadKey(b, i)]; if (!Array.isArray(r) || r.length < 2 || !r.every(spot)) throw new Error('townsfolk.json: roadlife has no road ' + RL.roadKey(b, i)); });
  }
  for (const t in d.towns) { const T = d.towns[t]; if (typeof T.n !== 'string' || !spot(T.market) || !spot(T.shrine) || (T.crier !== null && !spot(T.crier))) throw new Error('townsfolk.json: roadlife town ' + t); }
  const g = d.grid; if (!num(g.w) || !num(g.h) || g.cell !== RL.ENC.cell || !Array.isArray(g.codes) || g.codes.length !== g.w * g.h) throw new Error('townsfolk.json: roadlife grid');
  return d as RoadlifeData;
}

interface Bard { f: Folk; b: (typeof RL.BARDS)[number]; said: number; phase: string }
interface Crier { f: Folk; town: string; said: number }
interface Walk { gx: number; gy: number; path: number[][] | null; wi: number; search: SimSearch | null; big: boolean; prog: { t: number; d: number }; stuck: number; replans: number; replanD: number; tries: number; retryAt: number; done: boolean }
interface Member { f?: Folk; c?: Creature; i: number; said: number; w?: Walk }
/* the tile search a passer-by walks on: the townsfolk's ground (standable tiles and free steps, every door open) and the game's search */
export interface RoadNav { G: Ground; SIM: SimApi }
interface Encounter { kind: string; seed: string; t0: number; chk?: number; town: string | null; goal: Spot | null; walk: boolean; shout: boolean; members: Member[] }

const LANDS = new WeakMap<Ground, RL.Lands>();   // RL.lands per ground (nearestWild)
export class Roadlife {
  readonly bards: Bard[] = [];
  readonly criers: Crier[] = [];
  readonly enc: Encounter[] = [];
  readonly news: RL.News[] = [];
  advert: ((town: string, k: number, now: number) => string | null) | null = null;   // SBX-7: a paid advert in place of a flavour call (herald.ts callFor), set by the world
  rescue: Rescue | null = null;   // ROAD_RESCUE (rescue.ts): the passers-by can be hurt and helped, set by the world
  witness: Witness | null = null;   // ROAD_WITNESS (witness.ts): the passers-by tell what they saw, set by the world
  readonly byNid = new Map<number, Folk>();
  private rolled = new Map<string, number>();
  private tick = 0;
  private left = 0; private until = 0;   // this tick's search nodes (ROAD.budget) and the time it ends (ROAD.budgetMs)
  stats = { rolls: 0, searches: 0, navFailed: 0, encounters: 0, people: 0, beasts: 0, gone: 0, calls: 0, songs: 0, news: 0, lines: 0 };

  constructor(readonly realmId: string, readonly data: RoadlifeData, private host: RoadHost, private walk: number, private nav: RoadNav | null = null) {
    for (const t in data.towns) {
      const T = data.towns[t], name = RL.CRIERS[t as keyof typeof RL.CRIERS]; if (!T.crier || !name) continue;
      const f = this.body({ id: 'crier:' + t, name, role: 'crier', prof: 'crier', town: t, home: T.crier, blocks: [] }, 'cry');
      this.criers.push({ f, town: t, said: -1 });
    }
    const h = this.absH();
    for (const b of RL.BARDS) {
      if (b.stops.some(s => !data.venues[s[0]])) continue; const v = data.venues[b.stops[0][0]]!;
      const f = this.body({ id: 'bard:' + b.id, name: b.name, role: 'bard', prof: 'bard', town: RL.townOfVenue(b.stops[0][0]), home: v, blocks: [] }, 'play');
      const B: Bard = { f, b, said: -1, phase: '' }; this.bards.push(B); this.moveBard(B, h, 0);
    }
  }
  get bodies() { return [...this.byNid.values()]; }
  townName = (t: string) => (this.data.towns[t] && this.data.towns[t].n) || t;
  absH() { return RL.absHours(this.host.day(), this.host.hour()); }
  private body(d: FolkData, act: string) {
    const f = newFolk(this.host.nextNid(), this.realmId, d); f.act = f.doing = act; f.sent = act + '|' + act;
    this.byNid.set(f.nid, f); this.host.place(f); return f;
  }
  private drop(f: Folk) { if (!this.byNid.delete(f.nid)) return; if (this.rescue) this.rescue.forget(f); this.host.unplace(f); }
  /* a bard follows the clock: at the venue, or f of the way along the road */
  private bardPos(b: Bard['b'], h: number) {
    const at = RL.bardAt(b, h);
    if (at.phase === 'play') { const v = this.data.venues[at.venue]; return v ? { x: v[0], y: v[1], dx: 0, dy: 0, at } : null; }
    const p = RL.along(this.data.roads[RL.roadKey(b, at.i)], at.f); return p ? { x: p.x, y: p.y, dx: p.dx, dy: p.dy, at } : null;
  }
  private moveBard(B: Bard, h: number, dt: number) {
    const p = this.bardPos(B.b, h), f = B.f; if (!p) return;
    const dx = p.x - f.s.x, dy = p.y - f.s.y, d = Math.hypot(dx, dy), sp = f.speed;
    if (d > 1e-3) { f.s.x = p.x; f.s.y = p.y; f.s.sect = MV.facing(f.s.sect, d < 6 ? dx : p.dx, d < 6 ? dy : p.dy) ?? f.s.sect; f.changed = true; this.host.place(f); }
    f.speed = p.at.phase === 'road' && d < 6 && dt > 0 ? r2(d / dt) : 0; if (f.speed !== sp) f.changed = true;
    if (p.at.phase !== B.phase) { B.phase = p.at.phase; f.act = f.doing = p.at.phase === 'play' ? 'play' : 'walk'; f.d.town = RL.townOfVenue(p.at.phase === 'road' ? p.at.next! : p.at.venue); this.host.told(f); }
    return p;
  }
  /* the news of the realm (world.ts feeds it): kept as offline, newest last */
  addNews(n: Omit<RL.News, 't'>) { const o = Object.assign({}, n, { t: this.absH() }) as RL.News; const len = this.news.length; RL.addNews(this.news, o); if (this.news.length !== len || this.news[this.news.length - 1] === o) this.stats.news++; }
  nearTown(x: number, y: number) { let best: string | null = null, bd = Infinity; for (const t in this.data.towns) { const s = this.data.towns[t].shrine, d = Math.hypot(x - s[0], y - s[1]); if (d < bd) { bd = d; best = t; } } return best; }
  private say(f: Folk, line: string, saw = false) { this.stats.lines++; if (saw) this.host.told(f, line, true); else this.host.told(f, line); }

  /* one 50 ms tick: the bards walk, the passers-by walk; once a second the calls, the songs and the encounter rolls */
  step(dt: number) {
    this.tick++; this.left = ROAD.budget; this.until = performance.now() + ROAD.budgetMs; for (const f of this.byNid.values()) f.changed = false;
    if (this.nav) { const L = this.lands(); if (L && !L.done) L.step(RL.LANDS_STEP); }   // the lands, a slice a tick (once per ground)
    const h = this.absH();
    for (const B of this.bards) this.moveBard(B, h, dt);
    if (this.enc.length) {   // tick cost: the characters are read once a tick for every encounter, not once per encounter and member
      const cs = this.host.chars(this.realmId).filter(c => !c.ghost);
      for (let i = this.enc.length - 1; i >= 0; i--) if (!this.encStep(this.enc[i], dt, cs)) this.enc.splice(i, 1);
    }
    if (this.tick % 20 === 16) this.think(h);   // a tick of its own, not the townsfolk's (tick cost, 2026-12-23)
  }
  think(h = this.absH()) {
    const now = this.host.now();
    for (const B of this.bards) {
      const k = Math.floor(now / RL.BARD_EVERY), f = B.f; if (k === B.said || !this.host.hears(this.realmId, f.s.x, f.s.y, ROAD.bardHear)) continue;
      const p = this.bardPos(B.b, h); if (!p) continue; B.said = k; this.stats.songs++; this.say(f, RL.bardLine(B.b, p.at, now, this.townName));
    }
    for (const C of this.criers) {
      const k = Math.floor(now / RL.CRY.every), f = C.f; if (k === C.said || !this.host.hears(this.realmId, f.s.x, f.s.y, RL.CRY.hear)) continue;
      C.said = k; this.stats.calls++; this.say(f, (this.advert && this.advert(C.town, k, Date.now())) || RL.crierLine(C.town, this.townName, this.host.hour(), h, now, this.news));
    }
    this.roll(now);
  }
  /* ---------- encounters ---------- */
  private roll(now: number) {
    const slot = Math.floor(now / RL.ENC.slot);
    for (const c of this.host.chars(this.realmId)) {
      if (c.ghost || !this.host.wild(this.realmId, c.x, c.y)) continue;
      const [cx, cy] = RL.cellOf(c.x, c.y), code = RL.codeAt(this.data.grid, cx, cy); if (!code) continue;
      const key = cx + ',' + cy; if (this.rolled.get(key) === slot) continue; this.rolled.set(key, slot); this.stats.rolls++;
      if (this.enc.length >= ROAD.cap * Math.max(1, Math.ceil(this.host.chars(this.realmId).length / 4))) continue;
      if (this.around(c.x, c.y) >= ROAD.cap) continue;   // as offline (RLG.enc.length >= 3): nobody has more than ROAD.cap encounters about them
      const r = RL.encRoll(code, cx, cy, slot); if (r) this.start(r, c);
    }
    if (this.rolled.size > 400) for (const [k, s] of this.rolled) if (s < slot) this.rolled.delete(k);
  }
  /* soak 2026-12-12: an encounter stays while anyone sees it, so beside a character who stands still they used to gather, slot
     after slot, until the realm's cap (3 for every 4 characters): hundreds of extra bodies in view of the idle by the hour */
  around(x: number, y: number) { let n = 0; const r2 = ROAD.aroundR * ROAD.aroundR; for (const E of this.enc) if (E.members.some(m => { const s = this.pos(m); return (s.x - x) ** 2 + (s.y - y) ** 2 <= r2; })) n++; return n; }
  private stand(x: number, y: number) { return COL.canStand(this.host.world(this.realmId), x, y) && this.host.wild(this.realmId, x, y); }
  private spotNear(x: number, y: number, ang: number, r: [number, number]) {
    for (let k = 0; k < 12; k++) { const a = ang + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .45, rr = r[0] + (r[1] - r[0]) * ((k * 7) % 5) / 4, px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; if (this.stand(px, py)) return [px, py] as Spot; }
    return null;
  }
  /* the nearest town a passer-by can walk to (src/roadlife.js rlNearestTown): on its own land once the lands are known (RL.lands on the
     townsfolk's ground, a slice a tick, shared by the realms on one ground); 2026-12-14: pilgrims on the mainland north of Brackenwold
     were sent across the strait to its island shrine */
  private nearestWild(x: number, y: number) { return RL.nearestOnLand(this.data.wild, x, y, this.lands()); }
  landOf(x: number, y: number) { const L = this.lands(); return L && L.done ? L.of(x, y) : 0; }   // which land a point is on; 0 until they are known (wildcamps.ts)
  private lands(): RL.Lands | null {
    if (!this.nav) return null; const G = this.nav.G; let L = LANDS.get(G);
    if (!L) LANDS.set(G, L = RL.lands(G.w.W, G.w.H, G.passable, this.data.wild.map(t => [t[0], t[1] + .5, t[2] + 2.5] as [string, number, number])));
    return L;
  }
  start(r: NonNullable<ReturnType<typeof RL.encRoll>>, c: { x: number; y: number }): Encounter | null {
    const people = !!r.people, at = this.spotNear(c.x, c.y, r.ang, people ? RL.ENC.peopleR as [number, number] : RL.ENC.beastR as [number, number]); if (!at) return null;
    const tw = this.nearestWild(at[0], at[1]), T = tw && this.data.towns[tw[0]];
    const E: Encounter = { kind: r.kind, seed: r.seed, t0: this.host.now(), town: tw ? tw[0] : null, goal: null, walk: r.kind !== 'lost', shout: false, members: [] };
    if (r.people) {
      r.people.names.forEach((nm, i) => {
        const p = this.spotNear(at[0] + (i % 2 ? 1.2 : -1.2) * Math.ceil(i / 2), at[1] + .9 * i, 0, [0, 3]) || at;
        const f = this.body({ id: 'road:' + r.seed + ':' + i, name: nm + ', ' + r.people!.tag, role: r.people!.role, prof: r.people!.role, town: E.town || '', home: [r2(p[0]), r2(p[1])], blocks: [] }, 'walk');
        f.s.x = p[0]; f.s.y = p[1]; this.host.place(f); E.members.push({ f, i, said: -1 }); this.stats.people++;
      });
      if (T) E.goal = r.kind === 'pilgrims' ? T.shrine : T.market;
    } else if (this.host.spawn && r.beasts) {
      for (const [type, n] of r.beasts) for (let i = 0; i < n; i++) {
        const p = this.spotNear(at[0], at[1], i * 1.3, [0, 2.6]) || at, m = this.host.spawn(this.realmId, type, p[0], p[1]);
        if (m) { m.passing = true; E.members.push({ c: m, i, said: -1 }); this.stats.beasts++; }
      }
      const what = RL.encNews(r, this.host.names ? this.host.names() : {}); if (what && E.members.length) this.addNews({ k: 'enc', what, near: this.nearTown(at[0], at[1]) } as any);
    }
    if (!E.members.length) return null;
    this.enc.push(E); this.stats.encounters++; return E;
  }
  private leaves(E: Encounter) {   // over its time or far from everyone: it goes unless a beast is busy or anyone can see a member
    if (E.members.some(m => m.c && (m.c.state === 'stalk' || m.c.state === 'tele' || m.c.state === 'rec'))) return false;
    return E.members.every(m => !this.host.seen(this.realmId, this.pos(m).x, this.pos(m).y));
  }
  private alive(m: Member) { return m.f ? this.byNid.has(m.f.nid) : !!m.c && !m.c.dead; }
  private pos(m: Member) { const s = m.f ? m.f.s : m.c!.s; return s; }
  private encStep(E: Encounter, dt: number, chars: RoadChar[]): boolean {
    if (!E.members.every(m => this.alive(m))) E.members = E.members.filter(m => this.alive(m));
    const now = this.host.now();
    /* tick cost (soak 2026-12-12): an encounter beside an idle player is seen, so it stays (rule: it goes once nobody can see it) and
       the encounters near idle players fill up to the cap; each member's nearest character is found once a tick (squared, no
       allocation), and the leave test, which asks the realm who can see each member, runs twice a second rather than every tick */
    const near = E.members.map(m => { const s = this.pos(m); let d2 = Infinity; for (const c of chars) { const dx = c.x - s.x, dy = c.y - s.y, q = dx * dx + dy * dy; if (q < d2) d2 = q; } return Math.sqrt(d2); });
    const dist = (m: Member) => near[E.members.indexOf(m)];
    E.chk = ((E.chk || 0) + 1) % ROAD.leaveEvery;
    const far = near.every(d => d > ROAD.farR), over = now - E.t0 > RL.ENC.life;
    if (!E.members.length || (far || (over && E.chk === 0)) && this.leaves(E)) {
      for (const m of E.members) { if (m.f) this.drop(m.f); else if (m.c && this.host.banish) this.host.banish(this.realmId, m.c); }
      this.stats.gone++; return false;
    }
    if (E.kind === 'bandits' && !E.shout && E.members[0].c && dist(E.members[0]) < 12) { E.shout = true; if (this.host.shout) this.host.shout(this.realmId, E.members[0].c, RL.pickOf(RL.BANDIT_LINES, E.seed)); }
    const w = this.host.world(this.realmId), news = this.news[this.news.length - 1], R = this.rescue;
    const people = R && E.members[0].f ? E.members.map(m => m.f!) : null; if (R && people && this.tick % 20 === 7) R.think(people);
    const halt = !!R && !!people && people.some(f => R.down(f) || R.held(f));   // one lies wounded or is set upon: nobody walks on without them
    for (const m of E.members) {
      const f = m.f; if (!f) continue; const d = dist(m), sp = f.speed;
      if (halt) { f.speed = 0; if (sp) f.changed = true; continue; }
      if (E.kind === 'lost' && !E.walk && d < 6) { E.walk = true; const T = E.town && this.data.towns[E.town]; if (T) E.goal = T.market; }
      const k = Math.floor(now / RL.ENC.every) + m.i * 3;
      if (d < RL.ENC.hear && k !== m.said && !(R && R.quiet(f)) && (m.i === 0 || k % 2)) { m.said = k;
        const saw = this.witness && m.i === 0 ? this.witness.word(E, f.s.x, f.s.y, now, E.members.length > 1, E.seed) : null;
        if (saw) this.say(f, saw, true); else this.say(f, RL.personLine(f.d.role === 'pilgrim' ? 'pilgrim' : f.d.role === 'pedlar' ? 'pedlar' : 'traveller', Math.floor(now / RL.ENC.every), E.seed + m.i, { town: this.townName(E.town || ''), rumour: news ? RL.newsLine(news, this.townName)!.replace(/^Hear ye! /, '') : 'Wolves are thick this year, they say.' })); }
      if (E.walk && E.goal) this.walkTo(m, E.goal[0] + (m.i % 2 ? .9 : -.9) * m.i, E.goal[1] + .7 * m.i, dt, w);
      else f.speed = 0;
      if (f.speed !== sp) f.changed = true;
    }
    return true;
  }
  /* a passer-by's walk (game.js navTo / navStep, as the townsfolk's walkStep): a path from the search, followed waypoint by waypoint;
     no ground gained for ROAD.stuckS: sidestep, twice: plan again (a fourth re-plan without reaching a waypoint, or four stuck
     checks, or a failed search: stop, and try again ROAD.retryS later); after ROAD.tries failures they stand where they are (they
     leave once nobody sees them). Without a RoadNav (a bare test host) they step straight, as before. */
  private walkTo(m: Member, gx: number, gy: number, dt: number, w: COL.World) {
    const f = m.f!, now = this.host.now();
    if (!this.nav) {
      const q = RL.stepToward((x, y) => COL.canStand(w, x, y), f.s.x, f.s.y, gx, gy, this.walk * ROAD.walk * dt);
      if (q) { f.s.sect = MV.facing(f.s.sect, q[0] - f.s.x, q[1] - f.s.y) ?? f.s.sect; f.speed = r2(Math.hypot(q[0] - f.s.x, q[1] - f.s.y) / Math.max(dt, 1e-6)); f.s.x = q[0]; f.s.y = q[1]; f.changed = true; this.host.place(f); } else f.speed = 0;
      return;
    }
    let W = m.w; if (!W || W.gx !== gx || W.gy !== gy) W = m.w = { gx, gy, path: null, wi: 1, search: null, big: false, prog: { t: now, d: Infinity }, stuck: 0, replans: 0, replanD: Infinity, tries: 0, retryAt: 0, done: false };
    f.speed = 0;
    if (W.done || W.tries >= ROAD.tries || now < W.retryAt) return;
    if (Math.hypot(gx - f.s.x, gy - f.s.y) < ROAD.there) { W.done = true; return; }
    if (!W.path && !W.search) this.plan(W, f);
    if (W.search) {
      let st = W.search.status;
      /* tick cost (200 players, 2026-12-17): as the townsfolk's searches (FOLK.budgetMs), at most ROAD.budgetMs a tick as well as
         ROAD.budget nodes: on ground no search has crossed yet every step's line test is new and a node costs many times more (a
         realm with players spread over the wilds spent 20 ms a tick here). The path found is the same, a few ticks later.
         2026-12-23: half a millisecond, was one: the searches never run dry with 200 players, and the cheaper search
         (gridsearch.ts) and line tests (Ground.canStep) get as far in it as the old ones did in one. */
      while (st === 'running' && this.left > 0 && performance.now() < this.until) { const b = W.search.expanded; st = W.search.step(Math.min(ROAD.slice, this.left)); this.left -= Math.max(1, W.search.expanded - b); }
      if (st === 'running') return;
      if (st === 'found') { const p = smooth(W.search.path!, this.nav.G.clear).map(([x, y]) => [x + .5, y + .5]); p.unshift([f.s.x, f.s.y]); p.push([gx, gy]); W.path = p; W.wi = 1; W.search = null; W.prog = { t: now, d: Infinity }; }
      else { W.search = null; if (!W.big) { W.big = true; this.plan(W, f); return; } this.walkFails(W, now); return; }
    }
    const path = W.path!; if (W.wi >= path.length) { W.done = true; return; }
    const [tx, ty] = path[W.wi], dx = tx - f.s.x, dy = ty - f.s.y, l = Math.hypot(dx, dy);
    if (l < ROAD.arrive) { const nx = path[W.wi + 1]; if (!nx || l < .05 || this.nav.G.free(f.s.x, f.s.y, nx[0], nx[1])) { W.wi++; W.prog = { t: now, d: Infinity }; W.stuck = 0; return; } }   // a new waypoint once the way on is clear (no clipping the corner), progress measured afresh
    const sp = Math.min(l, this.walk * ROAD.walk * MV.MOVE_SCALE * dt), x0 = f.s.x, y0 = f.s.y;
    let moved = -1; { const [ux, uy] = crowdDir(this.host.near, this.realmId, f, dx / l, dy / l, dt, now, gx, gy, this.walk * ROAD.walk * MV.MOVE_SCALE);   // round whoever is in the way (townsfolk.ts crowdDir)
      if (ux !== dx / l || uy !== dy / l) { moved = COL.moveBy(w, f.s, ux * sp, uy * sp); if (moved < sp * MV.CROWD.free) { f.s.x = x0; f.s.y = y0; moved = -1; } } }   // walled that way: straight on
    if (moved < 0) moved = COL.moveBy(w, f.s, dx / l * sp, dy / l * sp);
    if (moved < sp * .3) { const side = W.stuck % 2 ? 1 : -1; moved += COL.moveBy(w, f.s, -side * dy / l * sp, side * dx / l * sp); }   // slide round whatever stands there
    f.speed = r2(moved / Math.max(dt, 1e-6)); if (f.s.x !== x0 || f.s.y !== y0) { f.s.sect = MV.facing(f.s.sect, dx, dy) ?? f.s.sect; f.changed = true; this.host.place(f); }
    const dw = Math.hypot(tx - f.s.x, ty - f.s.y);
    if (now - W.prog.t >= ROAD.stuckS) {
      if (!(dw < W.prog.d - .3)) { W.stuck++; W.prog.t = now;
        if (W.stuck === 2) {   // game.js navReplanLoop: a re-plan that has not brought them a metre nearer the goal than the last is a loop; the fourth gives up
          const d = Math.hypot(gx - f.s.x, gy - f.s.y); W.replans = d > W.replanD - 1 ? W.replans + 1 : 0; W.replanD = Math.min(W.replanD, d);
          if (W.replans > 3) return this.walkFails(W, now); this.plan(W, f); }
        else if (W.stuck >= 4) return this.walkFails(W, now);
      } else { W.stuck = 0; W.prog = { t: now, d: dw }; }
    }
  }
  private plan(W: Walk, f: Folk) {
    const G = this.nav!.G, [sx, sy] = G.snap(f.s.x, f.s.y), [gx, gy] = G.snap(W.gx, W.gy);
    W.path = null; W.search = null; W.wi = 1; W.prog = { t: this.host.now(), d: Infinity };
    if (G.free(f.s.x, f.s.y, W.gx, W.gy)) { W.path = [[f.s.x, f.s.y], [W.gx, W.gy]]; return; }
    const pad = W.big ? ROAD.bigPad : ROAD.pad, Wd = G.w.W, Hd = G.w.H; this.stats.searches++;
    W.search = newSearch({ sx, sy, gx, gy, passable: G.passable, canStep: G.canStep, minCost: 1, maxNodes: W.big ? ROAD.bigNodes : ROAD.maxNodes, goalR: 1.5,
      bounds: [Math.max(0, Math.min(sx, gx) - pad), Math.max(0, Math.min(sy, gy) - pad), Math.min(Wd - 1, Math.max(sx, gx) + pad), Math.min(Hd - 1, Math.max(sy, gy) + pad)] });
  }
  private walkFails(W: Walk, now: number) { this.stats.navFailed++; W.tries++; W.retryAt = now + ROAD.retryS; W.path = null; W.search = null; W.big = false; W.stuck = 0; W.replans = 0; W.replanD = Infinity; }
  snapshot() { return { bards: this.bards.map(B => ({ id: B.b.id, x: r2(B.f.s.x), y: r2(B.f.s.y), phase: B.phase })), criers: this.criers.length, enc: this.enc.map(E => ({ kind: E.kind, n: E.members.length })), news: this.news.slice(-5), stats: this.stats }; }
}
