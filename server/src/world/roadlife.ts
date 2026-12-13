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
       People (pilgrims, a pedlar, a lost traveller) are folk who walk straight for the nearest town's shrine or market (RL.stepToward
       on the realm's collision), saying their lines in earshot; herds, packs and brigands are creatures of the enc:<type> spawners
       (server/data/population.json, never filling by themselves, never saved). An encounter lasts RL.ENC.life seconds and goes once
       nobody can see it (a beast still hunting someone stays until it is done).
   Nothing is saved: the bards follow the clock, the news and the passers-by are the session's (rule 7 of docs/server/LIVING_WORLD.md
   leaves out what a restart may simply drop). */
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import RL = require('../../../shared/roadlife');
import { newFolk, type Folk, type FolkData, type Spot } from './townsfolk';
import type { Creature } from './creatures';

export interface RoadTown { n: string; market: Spot; shrine: Spot; crier: Spot | null }
export interface RoadlifeData { version: string; venues: Record<string, Spot | null>; roads: Record<string, Spot[]>; towns: Record<string, RoadTown>; wild: [string, number, number][]; grid: { w: number; h: number; cell: number; codes: number[] } }
export interface RoadChar { nid: number; x: number; y: number; ghost: boolean }
export interface RoadHost {
  now(): number; hour(): number; day(): number;
  world(realmId: string): COL.World;
  nextNid(): number; place(f: Folk): void; unplace(f: Folk): void;
  told(f: Folk, say?: string): void;
  hears(realmId: string, x: number, y: number, r: number): boolean;
  seen(realmId: string, x: number, y: number): boolean;
  chars(realmId: string): RoadChar[];
  wild(realmId: string, x: number, y: number): boolean;   // open land: not protected ground, not a sealed pocket
  spawn?(realmId: string, type: string, x: number, y: number): Creature | null;
  banish?(realmId: string, c: Creature): void;
  shout?(realmId: string, c: Creature, text: string): void;   // a creature's line overhead (the raids' say)
  names?(): Record<string, string>;   // species' names (the news of a pack)
}
export const ROAD = { walk: .45, seenR: 30, farR: 90, cap: 3, bardHear: 16, leaveEvery: 10, aroundR: 60 };   // leaveEvery: ticks between an old encounter's leave tests; aroundR: an encounter this near a character is one of its ROAD.cap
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
interface Member { f?: Folk; c?: Creature; i: number; said: number }
interface Encounter { kind: string; seed: string; t0: number; chk?: number; town: string | null; goal: Spot | null; walk: boolean; shout: boolean; members: Member[] }

export class Roadlife {
  readonly bards: Bard[] = [];
  readonly criers: Crier[] = [];
  readonly enc: Encounter[] = [];
  readonly news: RL.News[] = [];
  advert: ((town: string, k: number, now: number) => string | null) | null = null;   // SBX-7: a paid advert in place of a flavour call (herald.ts callFor), set by the world
  readonly byNid = new Map<number, Folk>();
  private rolled = new Map<string, number>();
  private tick = 0;
  stats = { rolls: 0, encounters: 0, people: 0, beasts: 0, gone: 0, calls: 0, songs: 0, news: 0, lines: 0 };

  constructor(readonly realmId: string, readonly data: RoadlifeData, private host: RoadHost, private walk: number) {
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
  private drop(f: Folk) { if (!this.byNid.delete(f.nid)) return; this.host.unplace(f); }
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
  private say(f: Folk, line: string) { this.stats.lines++; this.host.told(f, line); }

  /* one 50 ms tick: the bards walk, the passers-by walk; once a second the calls, the songs and the encounter rolls */
  step(dt: number) {
    this.tick++; for (const f of this.byNid.values()) f.changed = false;
    const h = this.absH();
    for (const B of this.bards) this.moveBard(B, h, dt);
    if (this.enc.length) {   // tick cost: the characters are read once a tick for every encounter, not once per encounter and member
      const cs = this.host.chars(this.realmId).filter(c => !c.ghost);
      for (let i = this.enc.length - 1; i >= 0; i--) if (!this.encStep(this.enc[i], dt, cs)) this.enc.splice(i, 1);
    }
    if (this.tick % 20 === 0) this.think(h);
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
  private nearestWild(x: number, y: number) { let best: [string, number, number] | null = null, bd = Infinity; for (const t of this.data.wild) { const d = Math.hypot(x - t[1], y - t[2]); if (d < bd) { bd = d; best = t; } } return best; }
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
    const w = this.host.world(this.realmId), news = this.news[this.news.length - 1];
    for (const m of E.members) {
      const f = m.f; if (!f) continue; const d = dist(m), sp = f.speed;
      if (E.kind === 'lost' && !E.walk && d < 6) { E.walk = true; const T = E.town && this.data.towns[E.town]; if (T) E.goal = T.market; }
      const k = Math.floor(now / RL.ENC.every) + m.i * 3;
      if (d < RL.ENC.hear && k !== m.said && (m.i === 0 || k % 2)) { m.said = k;
        this.say(f, RL.personLine(f.d.role === 'pilgrim' ? 'pilgrim' : f.d.role === 'pedlar' ? 'pedlar' : 'traveller', Math.floor(now / RL.ENC.every), E.seed + m.i, { town: this.townName(E.town || ''), rumour: news ? RL.newsLine(news, this.townName)!.replace(/^Hear ye! /, '') : 'Wolves are thick this year, they say.' })); }
      if (E.walk && E.goal) {
        const q = RL.stepToward((x, y) => COL.canStand(w, x, y), f.s.x, f.s.y, E.goal[0] + (m.i % 2 ? .9 : -.9) * m.i, E.goal[1] + .7 * m.i, this.walk * ROAD.walk * dt);
        if (q) { f.s.sect = MV.facing(f.s.sect, q[0] - f.s.x, q[1] - f.s.y) ?? f.s.sect; f.speed = r2(Math.hypot(q[0] - f.s.x, q[1] - f.s.y) / Math.max(dt, 1e-6)); f.s.x = q[0]; f.s.y = q[1]; f.changed = true; this.host.place(f); } else f.speed = 0;
      } else f.speed = 0;
      if (f.speed !== sp) f.changed = true;
    }
    return true;
  }
  snapshot() { return { bards: this.bards.map(B => ({ id: B.b.id, x: r2(B.f.s.x), y: r2(B.f.s.y), phase: B.phase })), criers: this.criers.length, enc: this.enc.map(E => ({ kind: E.kind, n: E.members.length })), news: this.news.slice(-5), stats: this.stats }; }
}
