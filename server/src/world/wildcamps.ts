/* Random camps in the wilds (docs/design/RANDOM_CAMPS.md). On by default (Asmax, 2026-12-23); WILD_CAMPS=off turns them off.
   A few temporary camps per realm stand in the mid and far wilds, each at a checked free site, for a while, and leave a trace:
     · nothing is spawned. A hostile camp is made of creatures the wilds already hold: idle ones of one kind, on the same land,
       that nobody is near, get a post at the camp as their home and walk there (Population.rehome); with nobody watching they are
       simply there after SETTLE_AFTER seconds, as any creature going home. Their spawners still count them, so a camp adds no
       creature, no loot and no gold to the realm, and none refills because its creature went camping. Their loot is their species' own;
     · when the camp breaks up those still living get their old homes back; when all of them have fallen it is cleared: those in view
       hear it fall silent and the criers have it as news (the named camps' event). Either way the ground keeps a trace for a while
       (cold ashes, a fallen tent), and no camp comes near that spot for CFG.rest seconds;
     · one camp in four is a travellers' camp: two or three people round a fire, who now and then tell of a hostile camp they saw;
     · sites come from the exported world: no tile of the footprint is a town's, a road, starter ground, a pocket, a
       resource node or a named site (the housing mask), its middle is clear and every prop stands on free ground, in the mid or far band of the encounter grid with no starter
       cell beside it, and away from towns, named camps and altars. Houses and characters are looked at when a camp is founded, and a
       house built on a standing camp's ground breaks it up. Its props block nobody;
     · props are only told to characters within CFG.show of a camp (combat { k: 'wildcamp' }, src/wildcamps.js): no client is
       ever sent a list of camps.
   Saved as the living system 'wild_camps': the camps, their members by actor id, the resting ground, the time to the next founding
   and the realm's own random stream, so a restart neither re-rolls nor doubles a camp. The row is written with the population's, in one
   transaction. With the switch off the system still restores: it sends the members of saved camps home and keeps an empty row. */
import COL = require('../../../shared/collision');
import RL = require('../../../shared/roadlife');
import AL = require('../../../shared/altars');
import WP = require('../../../shared/wildplaces');   // a camp never stands on a wild place
import { housingReasonAt, type HousingMask } from './housing';
import { newFolk, type Folk } from './townsfolk';
import { ACTIVE_RADIUS, type Creature, type Population } from './creatures';
import type { RoadlifeData } from './roadlife';
import type { WorldSystem } from './living';

export type Spot = [number, number];
export type Prop = [string, number, number];   // a sprite id and its place
export interface Site { x: number; y: number; band: number; land: string }

/* times in seconds, distances in metres */
export const CFG = {
  max: 4,                   // camps standing at once in a realm
  first: [60, 300], wait: [300, 900], retry: 5,   // to the first founding, between two, and to the next try when a site would not do
  stand: [2700, 5400], late: 1800,                // how long a camp stands, and how long it waits past that for watchers to go
  trace: 1200, rest: 7200,                        // how long the trace lies, and how long no camp comes near that ground
  apart: 220, clear: 90,                          // between two camps (or resting ground); from any character when founded
  town: 230, named: 90, post: 24, place: 30,      // from a town's shrine; from a named camp or an altar; from any other creature's post; from a wild place
  half: 5, core: 2, rough: .15, step: 5,          // the footprint (11 × 11 tiles), its clear middle, how much of the rest may be taken, the grid the sites are looked for on
  lend: 520,                                      // how far off its creatures may come from
  show: 56, hide: 72,                             // who is told of a camp's props, and when they are told to forget them
  roam: 1.2, here: 14,                            // how far round its post a member roams (between the fire and the tents, into neither); this near the fire it has arrived
  tent: 1.8,                                      // bare ground round every tent, lean-to, hut and lookout
  travellers: .25, hear: 14, talk: 24, tell: 700, // the travellers' share; who hears them, how often they speak, how far off a camp they tell of
};

interface Kind { n: string; types: string[]; size: [number, number]; lands: string[]; weight: number }
/* existing creatures only, each camp of one kind */
export const KINDS: Record<string, Kind> = {
  brigands: { n: 'The brigands\' camp', types: ['bandit'], size: [3, 5], lands: ['plains', 'forest', 'mountain'], weight: 3 },
  orcs: { n: 'The orc camp', types: ['orc'], size: [3, 5], lands: ['forest', 'plains', 'mountain'], weight: 3 },
  marsh: { n: 'The reed camp', types: ['lizardman'], size: [2, 4], lands: ['swamp'], weight: 3 },
  ratfolk: { n: 'The ratmen\'s camp', types: ['ratman'], size: [3, 4], lands: ['swamp', 'plains'], weight: 1 },
  ogres: { n: 'The ogres\' camp', types: ['ogre'], size: [2, 2], lands: ['mountain', 'plains'], weight: 1 },
};
export const TRAVELLERS = 'travellers';

/* Layouts, [sprite, dx, dy] from the fire. Four variants each: as written, mirrored across the camera's axis (x and y swapped, and
   with them the _x and _y art), and each of those with its small things turned to the other side. cp_ art is the camp kit's; the client draws the
   nearest older prop while a sprite is missing (src/wildcamps.js). */
const LAYOUT: Record<string, Prop[]> = {
  brigands: [['cp_fire', 0, 0], ['cp_tent_x', -4, -1.5], ['cp_tent_y', -0.5, -4.5], ['cp_leanto_x', -3.5, 3.2], ['cp_bedroll_x', -1.8, 2.2], ['cp_cookpot', 1.6, -1.2], ['cp_logseat', 1.5, 1.6], ['td_crates', 3.6, -3.4], ['td_sacks', 4.4, -2.2], ['td_firewood', 2.8, 3.2], ['cp_lookout', -4.6, -4.7]],
  orcs: [['cp_fire', 0, 0], ['cp_tent_hide', -4.2, -1], ['cp_tent_hide', -1, -4.4], ['cp_tent_hide', 3.8, -3.6], ['cp_totem', -3.4, -3.8], ['cp_dryrack', 3.8, 1], ['cp_stakes_x', -1.4, 4.7], ['cp_stakes_y', 4.7, -0.8], ['cp_logseat', 1.4, 1.8], ['td_firewood', -2.6, 3]],
  marsh: [['cp_fire', 0, 0], ['cp_hut_reed', -4, -1.8], ['cp_hut_reed', -0.6, -4.6], ['cp_dryrack', 3.4, -1.8], ['cp_dryrack', -3, 3.2], ['cp_logseat', 1.6, 1.6], ['td_firewood', 3, 2.8]],
  ratfolk: [['cp_fire', 0, 0], ['cp_leanto_x', -3.6, -1.6], ['cp_leanto_y', -0.8, -4], ['td_rubbish', 2.2, -2], ['td_sacks', 3.4, 1.2], ['cp_bedroll_y', -2.6, 1.8], ['cp_cookpot', 1.4, 1.2]],
  ogres: [['cp_fire', 0, 0], ['cp_tent_hide', -3.6, -3.2], ['bones_1', 2.6, 1.2], ['bones_2', -2.2, 2.8], ['cp_dryrack', 3.4, -2.4], ['td_firewood', 1.2, 3.6]],
  travellers: [['cp_fire', 0, 0], ['cp_tent_x', -3.6, -1.4], ['cp_leanto_y', -0.4, -3.8], ['cp_cookpot', 1.5, -1.3], ['cp_bedroll_x', -1.8, 2.2], ['cp_logseat', 1.6, 1.5], ['td_handcart', 3.8, -2.8], ['td_sacks', 4.2, -1.2]],
};
const POSTS: Spot[] = [[2.2, .2], [.2, 2.4], [-2, .4], [.6, -2.2], [2.3, 2.3], [-2.3, -2.3]];
const swap = (id: string) => id.endsWith('_x') ? id.slice(0, -2) + '_y' : id.endsWith('_y') ? id.slice(0, -2) + '_x' : id;
const big = (id: string) => /tent|leanto|hut|fire$/.test(id);
const roomy = (id: string) => /tent|leanto|hut|lookout/.test(id);
const r2 = (v: number) => Math.round(v * 100) / 100;
export function layout(kind: string, variant: number, x: number, y: number): Prop[] {
  const set: Prop[] = (LAYOUT[kind] || []).filter(p => big(p[0])), clear = (px: number, py: number) => set.every(q => Math.hypot(q[1] - px, q[2] - py) > 1.3);
  for (const [id, dx, dy] of LAYOUT[kind] || []) if (!big(id)) set.push((variant & 2) && clear(dy, dx) ? [swap(id), dy, dx] : [id, dx, dy]);   // the small things on the other side, where there is room
  return set.map(([id, dx, dy]) => variant & 1 ? [swap(id), r2(x + dy), r2(y + dx)] : [id, r2(x + dx), r2(y + dy)]);
}
/* what is left. A camp that was cleared stays as it fell, in front of whoever cleared it: the fire out, a tent down, a crate broken,
   until nobody looks (stepCamp). One that packed up leaves cold ashes and rubbish. */
export function trace(kind: string, variant: number, x: number, y: number, fallen: boolean): Prop[] {
  const all = layout(kind, variant, x, y);
  if (!fallen) { const log = all.find(p => p[0] === 'cp_logseat'), out: Prop[] = [['cp_fire_cold', x, y], ['td_rubbish', r2(x + 2.4), r2(y - 1.8)]]; if (log) out.push(log); return out; }
  const down = all.find(p => /tent/.test(p[0]));
  return all.map((p): Prop => p[0] === 'cp_fire' ? ['cp_fire_cold', x, y] : p === down ? ['cp_tent_fallen', p[1], p[2]] : p).concat([['cp_crate_broken', r2(x + 2.6), r2(y - 2.2)]]);
}

/* ---------- the sites: once per terrain ---------- */
/* free for a camp: what a house may stand on, and the wild creatures' own ground too (a house may not), only not on top of a post.
   The middle (CFG.core) is all free and standable; round it a tree, a rock or some water may stand on up to CFG.rough of the
   tiles, never a road, town, starter ground, pocket, node or named site: founding picks a layout whose props all stand on free tiles. */
export const free = (w: COL.World, mask: HousingMask, tx: number, ty: number) => { const r = housingReasonAt(mask, tx, ty); return (r === 'ok' || r === 'spawn') && COL.canStand(w, tx + .5, ty + .5); };
export function campSites(w: COL.World, mask: HousingMask, road: RoadlifeData, data: { camps: { x: number; y: number }[]; spawners: { x: number; y: number; max: number; type: string; herd?: boolean }[] }): Site[] {
  const out: Site[] = [], keep = data.camps.concat(AL.SITES), h = CFG.half, posts = data.spawners.filter(p => p.max > 0 && !p.herd)   /* a tamers' herd (src/wilds.js HERDS) takes no camp's ground */, most = CFG.rough * (2 * h + 1) ** 2;
  for (let y = h + 1; y < mask.H - h - 1; y += CFG.step) for (let x = h + 1; x < mask.W - h - 1; x += CFG.step) {
    const [cx, cy] = RL.cellOf(x, y), c = RL.decode(RL.codeAt(road.grid, cx, cy)); if (!c || c.band < 2 || !free(w, mask, x, y)) continue;
    let ok = true, rough = 0;
    for (let ty = y - h; ty <= y + h && ok; ty++) for (let tx = x - h; tx <= x + h; tx++) {
      if (free(w, mask, tx, ty)) continue; const r = housingReasonAt(mask, tx, ty);
      if (Math.max(Math.abs(tx - x), Math.abs(ty - y)) <= CFG.core || (r !== 'ground' && r !== 'water' && r !== 'ok' && r !== 'spawn') || ++rough > most) { ok = false; break; }
    }
    for (let j = -1; j <= 1 && ok; j++) for (let i = -1; i <= 1; i++) { const o = RL.decode(RL.codeAt(road.grid, cx + i, cy + j)); if (o && o.starter) { ok = false; break; } }
    if (!ok || road.wild.some(t => Math.hypot(t[1] - x - .5, t[2] - y - .5) < CFG.town) || keep.some(k => Math.hypot(k.x - x - .5, k.y - y - .5) < CFG.named) || posts.some(p => Math.hypot(p.x - x - .5, p.y - y - .5) < CFG.post) || WP.near(x + .5, y + .5, CFG.place)) continue;
    out.push({ x: x + .5, y: y + .5, band: c.band, land: c.kind });
  }
  return out;
}

/* ---------- a realm's camps ---------- */
interface Member { id: string; type: string; c: Creature; post: Spot; back: Spot }
export interface WildCamp {
  id: string; kind: string; variant: number; x: number; y: number;
  phase: 'stands' | 'cold'; until: number;   // stands: when it breaks up; cold: when the trace is gone (world seconds)
  fallen: boolean; fell: number;             // cleared; how many of its members have died
  members: Member[]; folk: Folk[]; said: number;
}
interface Rest { x: number; y: number; until: number }
export interface Rng { (): number; state(): number; setState(s: number): void }
export interface Watcher { key: object; x: number; y: number; send(payload: object): void }
export interface WildCampHost {
  now(): number;
  pop(): Population | null;
  sites(): Site[];
  stand(x: number, y: number): boolean;
  land(x: number, y: number): number;                          // the land a point is on; 0: not known (yet)
  starter(x: number, y: number): boolean;                      // Abeerdoom's starter grounds
  houseAt(x: number, y: number): boolean;
  anyone(x: number, y: number, r: number): boolean;            // a character (or ghost) within r
  watchers(): Iterable<Watcher>;                               // the characters being played; key: a new one for every connection
  hears(x: number, y: number, r: number): boolean;
  cleared(x: number, y: number, id: string, name: string): void;
  nextNid(): number; place(f: Folk): void; unplace(f: Folk): void; say(f: Folk, line: string): void;
}
export interface WildCampSave {
  v: 1; n: number; next: number; rng: number; rests: [number, number, number][];
  camps: { id: string; kind: string; variant: number; x: number; y: number; phase: 'stands' | 'cold'; left: number; fallen: boolean; fell: number; members: [string, string, number, number, number, number][] }[];
}

const DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const SEEN: Record<string, string> = { brigands: 'Brigands, a whole camp of them', orcs: 'Orcs, by the smell of it', marsh: 'Scaled folk, drying fish on racks', ratfolk: 'Ratmen, squabbling over sacks', ogres: 'Ogres. Two of them, and one fire' };
const TALK = ['Sit, if you come in peace. The fire is free.', 'We move on at first light. Or second.', 'Never sleep by the road. By the road is where they look.', 'There is stew. I would not ask what is in it.', 'Quiet night. I do not trust it.', 'My feet have opinions about these hills.'];

export class WildCamps {
  readonly camps: WildCamp[] = [];
  readonly rests: Rest[] = [];
  private seq = 0;
  private nextAt: number;
  private told = new WeakMap<object, Map<string, string>>();   // what each connection has been shown: camp id → phase
  stats = { founded: 0, cleared: 0, left: 0, gone: 0, refused: 0, lent: 0, housed: 0 };
  constructor(readonly realmId: string, private host: WildCampHost, private rng: Rng, readonly on: boolean) { this.nextAt = host.now() + this.span(CFG.first); }
  private span(r: number[]) { return r[0] + this.rng() * (r[1] - r[0]); }
  private int(r: number[]) { return r[0] + Math.floor(this.rng() * (r[1] - r[0] + 1)); }

  /* once a second */
  step() {
    if (!this.on) return;
    const now = this.host.now();
    for (let i = this.rests.length - 1; i >= 0; i--) if (now >= this.rests[i].until) this.rests.splice(i, 1);
    for (let i = this.camps.length - 1; i >= 0; i--) if (!this.stepCamp(this.camps[i], now)) this.camps.splice(i, 1);
    if (now >= this.nextAt) {
      if (this.camps.filter(c => c.phase === 'stands').length >= CFG.max) this.nextAt = now + CFG.wait[0];
      else if (this.found()) this.nextAt = now + this.span(CFG.wait);
      else { this.stats.refused++; this.nextAt = now + CFG.retry; }
    }
    this.show();
  }
  private stepCamp(k: WildCamp, now: number): boolean {
    if (k.phase === 'cold') { if (now < k.until || this.host.anyone(k.x, k.y, CFG.show)) return true; this.stats.gone++; return false; }   // a trace goes when nobody looks
    const pop = this.host.pop();
    if (k.kind !== TRAVELLERS) {
      k.members = k.members.filter(m => { if (m.c.dead) { k.fell++; return false; } return !m.c.pet && !!pop && pop.creatures.has(m.c); });
      if (!k.members.length) { this.end(k, now, k.fell > 0); return true; }
    } else this.talk(k, now);
    if (this.host.houseAt(k.x, k.y) || this.corners(k).some(([x, y]) => this.host.houseAt(x, y))) { this.stats.housed++; this.end(k, now, false); return true; }
    if (now >= k.until) {
      const busy = k.members.some(m => m.c.state !== 'idle' && m.c.state !== 'return');
      if (now >= k.until + CFG.late ? !busy : !busy && !this.host.anyone(k.x, k.y, CFG.show)) this.end(k, now, false);
    }
    return true;
  }
  private corners(k: { x: number; y: number }): Spot[] { const h = CFG.half; return [[k.x - h, k.y - h], [k.x + h, k.y - h], [k.x - h, k.y + h], [k.x + h, k.y + h], [k.x - h, k.y], [k.x + h, k.y], [k.x, k.y - h], [k.x, k.y + h]]; }
  /* cleared (every member fell) or broken up: the living go home, the trace stays, the ground rests */
  private end(k: WildCamp, now: number, fallen: boolean) {
    this.sendHome(k); for (const f of k.folk) this.host.unplace(f); k.folk = [];
    k.phase = 'cold'; k.fallen = fallen; k.until = now + CFG.trace; this.rests.push({ x: k.x, y: k.y, until: now + CFG.rest });
    if (fallen) { this.stats.cleared++; this.host.cleared(k.x, k.y, k.id, KINDS[k.kind].n); } else this.stats.left++;
  }
  private sendHome(k: WildCamp) { const pop = this.host.pop(); if (pop) for (const m of k.members) if (!m.c.dead && !m.c.pet && pop.creatures.has(m.c)) pop.rehome(m.c, m.back[0], m.back[1], undefined, true); k.members = []; }

  /* ---------- founding ---------- */
  private free(s: { x: number; y: number }) {
    for (const k of this.camps) if (Math.hypot(k.x - s.x, k.y - s.y) < CFG.apart) return false;
    for (const r of this.rests) if (Math.hypot(r.x - s.x, r.y - s.y) < CFG.apart) return false;
    return !this.host.houseAt(s.x, s.y) && !this.corners(s).some(([x, y]) => this.host.houseAt(x, y)) && !this.host.anyone(s.x, s.y, CFG.clear);
  }
  /* one try: a site and a kind off the realm's stream; null when the ground or the wilds round it would not do */
  found(): WildCamp | null {
    const sites = this.host.sites(); if (!sites.length) return null;
    const s = sites[Math.floor(this.rng() * sites.length)], trav = this.rng() < CFG.travellers, roll = this.rng(), turn = Math.floor(this.rng() * 4);
    if (!this.free(s) || !this.host.land(s.x, s.y)) return null;
    if (trav) { const v = this.fit(TRAVELLERS, turn, s); return v < 0 ? null : this.make(TRAVELLERS, v, s, []); }
    const kinds = Object.keys(KINDS).filter(k => KINDS[k].lands.includes(s.land)); let left = roll * kinds.reduce((a, k) => a + KINDS[k].weight, 0), kind = kinds[kinds.length - 1];
    for (const k of kinds) { left -= KINDS[k].weight; if (left < 0) { kind = k; break; } }
    const K = KINDS[kind]; if (!K) return null; const variant = this.fit(kind, turn, s); if (variant < 0) return null;
    const want = this.int(K.size), from = this.lenders(K, s).slice(0, want); if (from.length < K.size[0]) return null;
    return this.make(kind, variant, s, from);
  }
  /* the first layout, from the rolled one on, whose props all stand on free ground, the tents with bare ground round them; -1: none */
  private fit(kind: string, turn: number, s: Site) { for (let i = 0; i < 4; i++) { const v = (turn + i) % 4; if (layout(kind, v, s.x, s.y).every(p => this.host.stand(p[1], p[2]) && (!roomy(p[0]) || this.bare(p[1], p[2])))) return v; } return -1; }
  /* no tree, shrub, rock or water grows through a tent: every tile round it can be stood on */
  private bare(x: number, y: number) { const r = CFG.tent; for (let ty = Math.floor(y - r); ty <= y + r; ty++) for (let tx = Math.floor(x - r); tx <= x + r; tx++) if (Math.hypot(tx + .5 - x, ty + .5 - y) <= r && !this.host.stand(tx + .5, ty + .5)) return false; return true; }
  /* idle roaming creatures of the wilds that could walk here, nearest first */
  private lenders(K: Kind, s: Site): Creature[] {
    const pop = this.host.pop(), land = this.host.land(s.x, s.y), out: [number, Creature][] = []; if (!pop || !land) return [];
    const taken = new Set<Creature>(); for (const k of this.camps) for (const m of k.members) taken.add(m.c);
    for (const c of pop.creatures) {
      if (!K.types.includes(c.type) || c.state !== 'idle' || c.dead || c.hidden || c.pet || c.passing || c.gm || c.practice || c.summon || c.trip || c.raid || c.hue || c.bag || taken.has(c)) continue;
      if (c.sp.camp || c.sp.boss || c.sp.nightMax || !c.sp.max || c.sp.r < 14) continue;   // roaming posts only: no named camp's, fixed wild camp's (r 7), dungeon's or night creature
      const d = Math.hypot(c.home.x - s.x, c.home.y - s.y); if (d > CFG.lend || this.host.starter(c.home.x, c.home.y) || this.host.land(c.home.x, c.home.y) !== land) continue;
      if (this.host.anyone(c.s.x, c.s.y, ACTIVE_RADIUS)) continue;
      out.push([d, c]);
    }
    return out.sort((a, b) => a[0] - b[0] || (a[1].id < b[1].id ? -1 : 1)).map(o => o[1]);
  }
  private make(kind: string, variant: number, s: Site, from: Creature[]): WildCamp {
    const now = this.host.now(), pop = this.host.pop(), k: WildCamp = { id: 'wc' + (++this.seq), kind, variant, x: s.x, y: s.y, phase: 'stands', until: now + this.span(CFG.stand), fallen: false, fell: 0, members: [], folk: [], said: -1 };
    from.forEach((c, i) => {
      const post: Spot = [s.x + POSTS[i % POSTS.length][0], s.y + POSTS[i % POSTS.length][1]];
      k.members.push({ id: c.id, type: c.type, c, post, back: [c.home.x, c.home.y] }); pop!.rehome(c, post[0], post[1], CFG.roam); this.stats.lent++;
    });
    if (kind === TRAVELLERS) this.people(k);
    this.camps.push(k); this.stats.founded++; return k;
  }

  /* ---------- the travellers ---------- */
  private people(k: WildCamp) {   // who they are follows from the camp's id, so a restart brings the same people back
    const roles = [RL.PEOPLE.pedlar, RL.PEOPLE.lost, RL.PEOPLE.pilgrims], seed = this.realmId + ':' + k.id, n = 2 + RL.hash(seed + ':n') % 2;
    for (let i = 0; i < n; i++) {
      const P = roles[(RL.hash(seed + ':r') + i) % roles.length], name = P.names[RL.hash(seed + ':' + i) % P.names.length], [dx, dy] = POSTS[i];
      const f = newFolk(this.host.nextNid(), this.realmId, { id: 'wcf:' + k.id + ':' + i, name: name + ', ' + P.tag, role: P.role, prof: P.role, town: '', home: [r2(k.x + dx), r2(k.y + dy)], blocks: [] });
      f.act = f.doing = 'idle'; f.sent = 'idle|idle'; f.s.sect = [4, 6, 0][i]; k.folk.push(f); this.host.place(f);
    }
  }
  private talk(k: WildCamp, now: number) {
    const t = Math.floor(now / CFG.talk); if (t === k.said || !k.folk.length || !this.host.hears(k.x, k.y, CFG.hear)) return;
    k.said = t; const f = k.folk[t % k.folk.length], word = t % 2 ? this.rumour(k) : null;
    this.host.say(f, word || TALK[RL.hash(k.id + ':' + t) % TALK.length]);
  }
  /* what they saw on the way: the nearest hostile camp, by its direction alone */
  rumour(k: { x: number; y: number }): string | null {
    let best: WildCamp | null = null, bd = CFG.tell; for (const o of this.camps) { if (o.phase !== 'stands' || o.kind === TRAVELLERS) continue; const d = Math.hypot(o.x - k.x, o.y - k.y); if (d < bd) { bd = d; best = o; } }
    if (!best) return null;
    const a = Math.atan2(best.y - k.y, best.x - k.x), dir = DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
    return `We saw smoke to the ${dir}. ${SEEN[best.kind]}. We went round.`;
  }

  /* ---------- who is shown what ---------- */
  props(k: WildCamp): Prop[] { return k.phase === 'stands' ? layout(k.kind, k.variant, k.x, k.y) : trace(k.kind, k.variant, k.x, k.y, k.fallen); }
  private show() {
    for (const v of this.host.watchers()) {
      let m = this.told.get(v.key); if (!this.camps.length && !m) continue;
      if (m) for (const id of m.keys()) { const k = this.camps.find(o => o.id === id); if (!k || Math.hypot(k.x - v.x, k.y - v.y) > CFG.hide) { m.delete(id); v.send({ k: 'wildcamp', id, ph: 'gone' }); } }
      for (const k of this.camps) {
        if (Math.hypot(k.x - v.x, k.y - v.y) > CFG.show || (m && m.get(k.id) === k.phase)) continue;
        if (!m) this.told.set(v.key, m = new Map()); m.set(k.id, k.phase); v.send({ k: 'wildcamp', id: k.id, ph: k.phase, p: this.props(k) });
      }
    }
  }

  /* ---------- the row ---------- */
  save(): WildCampSave {
    const now = this.host.now(), left = (t: number) => Math.ceil(t - now);
    return { v: 1, n: this.seq, next: Math.max(0, left(this.nextAt)), rng: this.rng.state(), rests: this.rests.map(r => [r.x, r.y, left(r.until)] as [number, number, number]),
      camps: this.camps.map(k => ({ id: k.id, kind: k.kind, variant: k.variant, x: k.x, y: k.y, phase: k.phase, left: left(k.until), fallen: k.fallen, fell: k.fell,
        members: k.members.filter(m => !m.c.dead).map(m => [m.id, m.type, r2(m.post[0]), r2(m.post[1]), r2(m.back[0]), r2(m.back[1])] as [string, string, number, number, number, number]) })) };
  }
  /* the saved camps again, `away` seconds later. The population is restored first: a member is found by its id, and one the
     population did not keep has simply left. Throws on a row it cannot read (Living keeps that row aside and starts fresh). */
  restore(d: WildCampSave, away: number) {
    const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v), now = this.host.now(), pop = this.host.pop();
    if (!d || d.v !== 1 || !Array.isArray(d.camps) || !Array.isArray(d.rests) || !Number.isSafeInteger(d.n) || d.n < 0 || !num(d.next) || !num(d.rng)) throw new Error('wild_camps row: unknown shape');
    const byId = new Map<string, Creature>(); if (pop) for (const c of pop.creatures) byId.set(c.id, c);
    const read: WildCamp[] = [], seen = new Set<string>();
    for (const o of d.camps) {
      if (!o || typeof o.id !== 'string' || seen.has(o.id) || !(o.kind === TRAVELLERS || Object.prototype.hasOwnProperty.call(KINDS, o.kind)) || !num(o.x) || !num(o.y) || !num(o.left) || !num(o.fell) || (o.phase !== 'stands' && o.phase !== 'cold') || !Array.isArray(o.members)) throw new Error('wild_camps row: a bad camp');
      seen.add(o.id);
      const k: WildCamp = { id: o.id, kind: o.kind, variant: o.variant & 3, x: o.x, y: o.y, phase: o.phase, until: now + o.left - away, fallen: o.fallen === true, fell: o.fell, members: [], folk: [], said: -1 };
      for (const m of o.members) {
        if (!Array.isArray(m) || typeof m[0] !== 'string' || ![m[2], m[3], m[4], m[5]].every(num)) throw new Error('wild_camps row: a bad member');
        const c = byId.get(m[0]); if (!c || c.type !== m[1]) continue; byId.delete(m[0]); if (this.on && o.phase === 'stands') c.near = CFG.roam; k.members.push({ id: m[0], type: m[1], c, post: [m[2], m[3]], back: [m[4], m[5]] });
      }
      read.push(k);
    }
    if (!this.on) { for (const k of read) this.sendHome(k); return; }   // switched off: everyone goes home, nothing is kept
    this.seq = d.n; this.rng.setState(d.rng); this.nextAt = now + Math.max(0, d.next - away);
    for (const r of d.rests) if (Array.isArray(r) && r.every(num) && r[2] > away) this.rests.push({ x: r[0], y: r[1], until: now + r[2] - away });
    for (const k of read) { this.camps.push(k); if (k.phase === 'stands' && k.kind === TRAVELLERS) this.people(k); }
  }
  snapshot() { return { on: this.on, camps: this.camps.map(k => ({ id: k.id, kind: k.kind, phase: k.phase, x: k.x, y: k.y, members: k.members.length, here: k.members.filter(m => Math.hypot(m.c.s.x - k.x, m.c.s.y - k.y) < CFG.here).length, fell: k.fell })), rests: this.rests.length, stats: this.stats }; }
}

export function wildCampsSystem(of: () => WildCamps, note: (what: string, extra: Record<string, unknown>) => void = () => {}): WorldSystem {
  return { key: 'wild_camps', version: 1,
    restore(saved, away) {
      if (!saved) return; if (saved.version !== 1) throw new Error('wild_camps row: unknown version ' + saved.version);
      const w = of(); w.restore(saved.data as WildCampSave, away); note('wild camps restored', { realm: w.realmId, on: w.on, camps: w.camps.length });
    },
    snapshot: () => { const w = of(); return w.on ? w.save() : { v: 1, n: 0, next: 0, rng: 0, rests: [], camps: [] }; } };
}
