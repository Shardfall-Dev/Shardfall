/* MP-04-04e part 3 — dungeon expeditions online (Living World step 6, part 4; docs/server/ADVENTURERS.md "Outlaws and expeditions").
   The offline game's NPC expeditions (src/expeditions.js, the pure SIM.EXP_CFG, expReady, expDepth, expNext in src/world.js) for the
   wandering adventurers of adventurers.ts:
     · forming a party (expTick, every 30 s, at most one new party a call): two lawful adventurers resting in the same town, both fit
       and strong enough for the dungeon's first level (SIM.expReady), now and then (EXP_CFG.every, chance) set out together, the
       stronger leading; they first buy EXP_CFG.extra supplies at today's prices (expShopCfg) for 12 s;
     · the journey: along the exported way from their town to the dungeon's mouth (server/data/townsfolk.json expeditions, searched
       once at export with the game's own search; offline the travel graph also takes boats, so Moonglen, an island, sends none
       online), down its stair; the leader waits up to 25 s for a partner that has fallen behind (expWaitMate);
     · inside: the leader walks from creature to creature of its level (expPrey: alive, not a boss, within the weaker one's power + 5,
       never one within 50 m of a character), the partner keeps close behind (EXP_CFG.follow); both fight what they meet and loot
       their own kills; they go a level deeper while both are well and the level has been worked (SIM.expNext), as deep as the weaker
       can take (SIM.expDepth). Inside a level a walk is a search over its box (the game's own search, smoothed), so it stays on the
       floor whether anyone sees it or not;
     · retreat (SIM.expNext): one badly hurt with no draught, supplies low, a full haul, enough kills, the time up, a flight, or one of
       them dead; both climb back up the stairs and walk home, where the expedition ends and the usual town life takes over;
     · bounded (§17): one party per dungeon, then it rests EXP_CFG.rest seconds; a party that takes too long (time + overrun) or has
       not moved for two minutes outside a fight breaks up, each finding its own way home.
   Saved with the living system 'adventurers': each dungeon's rest and counters. A party in progress is not saved (offline neither):
   after a restart its members walk home from where they stood. */
import type { Adventurers, Adv } from './adventurers';
import { groundOf, smooth, type Spot } from './townsfolk';

export interface ExpLevel { id: number; box: [number, number, number, number]; power: number; entry: Spot; from: Spot; up: Spot; upTo: Spot; down: Spot | null; downTo: Spot | null }
export interface ExpDungeon { id: string; n: string; levels: ExpLevel[]; mouth: Spot; out: Spot; ways: Record<string, Spot[]> }
export interface ExpData { dungeons: ExpDungeon[] }

/* the exported registry (src/online.js onExpeditionsSource): a hand edit or a bad export must stop the boot */
export function checkExpeditions(t: any): ExpData | null {
  if (t === undefined || t === null) return null;
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v), spot = (p: unknown): p is Spot => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]);
  if (typeof t !== 'object' || !Array.isArray(t.dungeons)) throw new Error('townsfolk.json: bad expeditions');
  const ids = new Set<string>(), inBox = (b: number[], p: Spot) => p[0] >= b[0] && p[0] < b[2] && p[1] >= b[1] && p[1] < b[3];
  for (const D of t.dungeons) {
    if (!D || typeof D.id !== 'string' || ids.has(D.id) || typeof D.n !== 'string' || !spot(D.mouth) || !spot(D.out) || !Array.isArray(D.levels) || !D.levels.length || !D.ways || typeof D.ways !== 'object') throw new Error('townsfolk.json: bad expedition dungeon ' + (D && D.id));
    ids.add(D.id);
    D.levels.forEach((L: any, i: number) => {
      const last = i === D.levels.length - 1;
      if (!L || !Array.isArray(L.box) || L.box.length !== 4 || !L.box.every(num) || !num(L.power) || ![L.entry, L.from, L.up, L.upTo].every(spot) || (last ? L.down !== null || L.downTo !== null : !spot(L.down) || !spot(L.downTo))) throw new Error('townsfolk.json: bad level ' + i + ' of ' + D.id);
      if (!inBox(L.box, L.entry) || !inBox(L.box, L.up) || (!last && !inBox(L.box, L.down)) || (!last && !inBox(D.levels[i + 1].box, L.downTo)) || (i > 0 && !inBox(D.levels[i - 1].box, L.upTo))) throw new Error('townsfolk.json: level ' + i + ' of ' + D.id + ' has a stair outside its box');
    });
    for (const k of Object.keys(D.ways)) { const w = D.ways[k]; if (!Array.isArray(w) || w.length < 2 || !w.every(spot) || Math.hypot(w[w.length - 1][0] - D.out[0], w[w.length - 1][1] - D.out[1]) > .01) throw new Error('townsfolk.json: bad way from ' + k + ' to ' + D.id); }
  }
  return { dungeons: t.dungeons };
}

export const EXPED = {
  tick: 30,          // seconds between two looks for a new party (expTick)
  shopFor: 12,       // seconds of shopping before setting out (expLeadThink)
  errand: 2.5,       // seconds between two errands while shopping (advTown)
  wait: 25, noWait: 30, far: 18,   // expWaitMate: the leader waits up to 25 s for a partner 18 m behind or on another level, then not for 30 s
  stall: 120, stallR: 4,           // expStalled: nobody has moved 4 m in two minutes outside a fight
  pace: .6, run: .95, chase: .55, mateFar: .75,   // SF.WALK × these (expStep, expFollow)
  hop: 1.4,          // a stair is taken this close to it
  near: 5,           // the leader stops this close to its prey (advThink then makes it a fight)
  partner: 12,       // inside, the leader waits for a partner further than this (expStep)
  replan: 6, replanGap: 2,   // a walk is searched again when its goal moved this far, at most every 2 s
  nodes: 12000,      // a search inside one level's box (90 × 90 tiles) never needs more
  ignore: 120,       // seconds a creature it could not walk to is left alone
};
const GO_LINES = (n: string, mate: string) => ['To ' + n + '! Bring bandages.', mate + ', you and I. ' + n.replace(/^the /, 'The ') + '.', 'Gold in the deep places, they say.'];
const IN_LINES = ['Torches up.', 'Stay close.', 'Quietly now.'];
const BACK_LINES = ['Back to town, now!', 'Fall back to the stairs!', 'That is enough for one day.'];
const HOME_LINES = ['Home, and richer for it.', 'Never again. Until next week.', 'Drinks are on me.'];

export type Phase = 'shop' | 'travel' | 'in' | 'home';
interface Dun { d: ExpDungeon; party: Party | null; restUntil: number; trips: number; kills: number; tryAt: number }
export interface Party {
  D: Dun; lead: Adv; mate: Adv; deep: number; level: number; phase: Phase; t0: number; levelT0: number; kills: number; haul0: number; why: string;
  goal: number; want: number; levelAt: number; levelKills0: number; stall: { t: number; at: Spot[] } | null; waitAt: number; noWait: number; ignore: Map<number, number>;
}
/* an adventurer on an expedition (party) or on its way home from one (party null) */
export interface ExpMember { party: Party | null; role: 'lead' | 'mate' | 'home'; kills0: number; path: Spot[] | null; pi: number; key: string; planAt: number; run: boolean }

const first = (n: string) => n.split(',')[0];
const dist = (a: Adv, x: number, y: number) => Math.hypot(a.f.s.x - x, a.f.s.y - y);

export class Expeditions {
  readonly dungeons: Dun[] = [];
  readonly parties: Party[] = [];
  stats = { formed: 0, entered: 0, deeper: 0, home: 0, ended: 0, deaths: 0, kills: 0, hops: 0, searches: 0, unstuck: 0 };
  retreats: Record<string, number> = {};
  refused: Record<string, number> = {};
  private at = 0;
  private rng: () => number;
  constructor(private A: Adventurers, data: ExpData | null) {
    if (data) for (const d of data.dungeons) this.dungeons.push({ d, party: null, restUntil: 0, trips: 0, kills: 0, tryAt: 0 });
    this.rng = A.SIM.stream(2026 + 31, 'expeditions:' + A.realmId);   // its own dice: the adventurers' stream is not shifted (expR)
  }
  private get cfg() { return this.A.SIM.EXP_CFG; }
  private get host() { return this.A.host; }

  /* ---------- where: the dungeon level a point is on (its box), 0 on the surface ---------- */
  where(x: number, y: number): { D: Dun; i: number } | null {
    for (const D of this.dungeons) for (let i = 0; i < D.d.levels.length; i++) { const b = D.d.levels[i].box; if (x >= b[0] && x < b[2] && y >= b[1] && y < b[3]) return { D, i }; }
    return null;
  }
  /* a number for the level (1, 2, … across every dungeon), 0 on the surface */
  levelOf(x: number, y: number): number { let n = 0; for (const D of this.dungeons) for (const L of D.d.levels) { n++; const b = L.box; if (x >= b[0] && x < b[2] && y >= b[1] && y < b[3]) return n; } return 0; }
  private levelIn(D: Dun, a: Adv) { const w = this.where(a.f.s.x, a.f.s.y); return w && w.D === D ? w.i + 1 : 0; }
  phase(a: Adv): Phase | null { const x = a.exp; return !x ? null : x.party ? x.party.phase : 'home'; }
  goalOf(a: Adv): number { const p = a.exp && a.exp.party; return p ? p.goal : 0; }
  /* expShopCfg: the extra supplies an expedition buys before it sets out */
  shopCfg(a: Adv) { const p = a.exp && a.exp.party; if (!p || p.phase !== 'shop') return null; const C = this.A.cfg; return Object.assign({}, C, { stock: Object.assign({}, C.stock, this.cfg.extra) }); }

  /* ---------- forming a party (expTick: every 30 s, at most one new party a call) ---------- */
  tick(now: number) {
    if (!this.dungeons.length || now < this.at) return; this.at = now + EXPED.tick;
    for (const D of this.dungeons) { const p = D.party; if (!p) continue;
      if (!this.live(p)) this.end(p, 'the party broke up', now);
      else if (now - p.t0 > this.cfg.time + this.cfg.overrun) this.end(p, 'took too long: each finds the way home', now);
      else if (this.stalled(p, now)) this.end(p, 'stuck on the way: each finds the way home', now); }
    const A = this.A, C = this.cfg;
    for (const D of this.dungeons) {
      if (D.party || now < D.restUntil || now < D.tryAt) continue; D.tryAt = now + C.every * (.5 + this.rng());
      if (this.rng() > C.chance) continue;
      const pool = A.list.filter(a => !a.d.crim && !a.exp && !a.trip && !a.body && a.fr.dead === null && a.mode === 'town' && A.inTown(a) && !!D.d.ways[a.town]);
      const m = (o: Adv) => ({ power: this.host.power(o), hpF: o.fr.hp / o.fr.max, inTown: A.inTown(o), ghost: false, crim: !!o.d.crim, mode: o.mode });
      let best: { a: Adv; b: Adv; deep: number; sc: number } | null = null;
      for (const a of pool) for (const b of pool) {
        if (a === b || a.town !== b.town || a.d.id > b.d.id) continue;
        const r = this.A.SIM.expReady({ a: m(a), b: m(b), dungeon: { levels: D.d.levels, busy: false, restUntil: D.restUntil }, now }, C);
        if (!r.ok) { const k = r.why || '?'; this.refused[k] = (this.refused[k] || 0) + 1; continue; }
        const sc = (r.deep || 0) + (this.host.power(a) + this.host.power(b)) / 200; if (!best || sc > best.sc) best = { a, b, deep: r.deep || 1, sc };
      }
      if (best) { this.start(D, best.a, best.b, best.deep, now); return; }
    }
  }
  /* expStart: the stronger leads; both shop first */
  start(D: Dun, a: Adv, b: Adv, deep: number, now: number): Party {
    const lead = this.host.power(a) >= this.host.power(b) ? a : b, mate = lead === a ? b : a;
    const p: Party = { D, lead, mate, deep, level: 0, phase: 'shop', t0: now, levelT0: now, kills: 0, haul0: 0, why: 'buying supplies', goal: 0, want: 0, levelAt: -1, levelKills0: 0, stall: null, waitAt: 0, noWait: 0, ignore: new Map() };
    for (const e of [lead, mate]) { e.exp = { party: p, role: e === lead ? 'lead' : 'mate', kills0: e.rec.kills, path: null, pi: 0, key: '', planAt: 0, run: false }; e.thinkAt = 0; e.busyAt = now; e.noShop = -1e9; e.g = -1; this.A.set(e, 'exp', 'shop'); }
    D.party = p; this.parties.push(p); this.stats.formed++;
    this.A.say(lead, GO_LINES(D.d.n, first(mate.d.name)), 0);
    return p;
  }
  private live(p: Party) { return this.parties.includes(p) && [p.lead, p.mate].some(e => e.exp && e.exp.party === p); }
  /* expStalled: nobody in the party has moved 4 m in 120 s, and nobody is fighting */
  private stalled(p: Party, now: number) {
    const ms = [p.lead, p.mate].filter(m => m.fr.dead === null && m.exp && m.exp.party === p); if (!ms.length) return false;
    if (ms.some(m => m.mode === 'fight')) { p.stall = null; return false; }
    const at = ms.map(m => [m.f.s.x, m.f.s.y] as Spot);
    if (!p.stall || at.some((q, i) => !p.stall!.at[i] || Math.hypot(q[0] - p.stall!.at[i][0], q[1] - p.stall!.at[i][1]) > EXPED.stallR)) { p.stall = { t: now, at }; return false; }
    return now - p.stall.t > EXPED.stall;
  }
  /* expEnd: both back to their normal lives (in town, or each on its own way home); the dungeon rests */
  end(p: Party, why: string, now: number) {
    const D = p.D;
    for (const e of [p.lead, p.mate]) if (e.exp && e.exp.party === p) {
      e.exp = null; if (e.fr.dead !== null) continue;
      if (!this.levelOf(e.f.s.x, e.f.s.y) && this.A.inTown(e)) { if (e.mode === 'exp') this.A.arrived(e); }
      else this.sendHome(e);
    }
    const i = this.parties.indexOf(p); if (i >= 0) this.parties.splice(i, 1);
    if (D.party === p) { D.party = null; D.restUntil = now + this.cfg.rest; D.trips++; D.kills += p.kills; }
    this.stats.ended++; this.stats.kills += p.kills;
    void why;
  }
  /* one off an expedition (it ended, it broke up, a restart) walks home on its own: up the stairs, the way back, home */
  sendHome(a: Adv) {
    a.exp = { party: null, role: 'home', kills0: a.rec.kills, path: null, pi: 0, key: '', planAt: 0, run: false };
    a.trip = null; a.g = -1; a.anchor = null; a.help = null; a.roam = null; this.A.set(a, 'exp', 'walk');
  }
  /* expDied: an adventurer on an expedition died; the other turns for home */
  died(a: Adv) {
    const x = a.exp; if (!x) return; a.exp = null; const p = x.party; if (!p) return; this.stats.deaths++;
    if (p.lead === a && p.mate.exp && p.mate.exp.party === p) { p.mate.exp.role = 'lead'; p.lead = p.mate; p.mate = a; }
    if (p.phase !== 'home') { p.phase = 'home'; p.why = 'retreating: one of us fell'; this.count('one of us fell'); this.clearPaths(p); }
  }
  private count(why: string) { this.retreats[why] = (this.retreats[why] || 0) + 1; }
  private clearPaths(p: Party) { for (const e of [p.lead, p.mate]) if (e.exp && e.exp.party === p) { e.exp.path = null; e.exp.key = ''; } }

  /* ---------- thinking (adventurers.ts decide hands over when it is not fighting) ---------- */
  fighting(a: Adv, now: number) { const p = a.exp && a.exp.party; if (p && a.exp!.role === 'lead' && p.phase === 'in' && this.live(p)) this.leadThink(p, null, now); }
  think(a: Adv, d: { act: string; why: string[] }, now: number): boolean {
    const x = a.exp!; const p = x.party;
    if (a.mode === 'fight') { a.fr.foe = 0; }
    x.run = d.act === 'flee';
    if (!p) { if (a.mode !== 'exp' && a.mode !== 'loot') this.A.set(a, 'exp', 'walk'); return true; }   // on its own way home
    if (!this.live(p)) { this.sendHome(a); return true; }
    if (d.act === 'flee' && p.phase === 'travel' && x.role === 'lead') { p.phase = 'home'; p.why = 'retreating: hurt on the road'; this.count('hurt on the road'); this.clearPaths(p); }   // outside, a flight is the run for home
    if (x.role === 'lead') this.leadThink(p, d, now);
    if (a.mode === 'loot') return true;   // its own kill first (advLoot comes before expThink offline)
    if (p.phase === 'shop' && this.A.inTown(a) && now >= a.busyAt && this.A.errand(a, now)) { a.busyAt = now + EXPED.errand; this.A.set(a, 'exp', 'trade'); return true; }
    if (a.mode !== 'exp' || a.f.doing !== (p.phase === 'shop' ? 'shop' : 'walk')) this.A.set(a, 'exp', p.phase === 'shop' ? 'shop' : 'walk');
    return true;
  }
  private member(o: Adv) { return { hpF: o.fr.dead !== null ? 0 : o.fr.hp / o.fr.max, bandages: o.sup.bandage, draughts: o.sup.draught, reagents: o.sup.reagent, caster: this.A.caster(o), archer: o.D.style === 'archer', arrows: o.sup.arrow, ghost: o.fr.dead !== null }; }
  /* expLeadThink */
  private leadThink(p: Party, d: { act: string; why: string[] } | null, now: number) {
    const D = p.D, L = p.lead, C = this.cfg;
    if (p.phase === 'shop') { if (now - p.t0 > EXPED.shopFor) { p.phase = 'travel'; p.why = 'travelling to ' + D.d.n; p.haul0 = p.lead.haul + p.mate.haul; this.clearPaths(p); } return; }
    if (p.phase === 'travel') { const lv = this.levelIn(D, L); if (lv) { p.phase = 'in'; p.level = lv; p.levelT0 = now; p.why = 'exploring level ' + lv; this.stats.entered++; this.A.say(L, IN_LINES); this.clearPaths(p); } return; }
    if (p.phase === 'home') { if (!this.levelOf(L.f.s.x, L.f.s.y) && this.A.inTown(L)) { this.stats.home++; this.A.say(L, HOME_LINES); this.end(p, 'back from ' + D.d.n, now); } return; }
    // inside
    const lv = this.levelIn(D, L); if (lv && lv !== p.level) { p.level = lv; p.levelT0 = now; } if (lv && lv >= (p.want || 1)) p.want = 0;
    p.kills = [p.lead, p.mate].reduce((s, o) => s + Math.max(0, o.rec.kills - (o.exp && o.exp.party === p ? o.exp.kills0 : o.rec.kills)), 0);
    const going = !!(p.want && lv && lv < p.want);
    if (p.levelAt !== p.level) { p.levelAt = p.level; p.levelKills0 = p.kills; }
    const prey = this.preyFor(p, now);
    const s = { members: [p.lead, p.mate].map(o => this.member(o)), level: p.level, deep: p.deep, kills: p.kills, levelKills: p.kills - p.levelKills0, haul: p.lead.haul + p.mate.haul - p.haul0, t: now - p.t0, levelT: now - p.levelT0, cleared: !prey };
    let n = this.A.SIM.expNext(s, C);
    if (d && (d.act === 'flee' || d.act === 'town' || d.act === 'return')) n = { act: 'retreat', why: d.act === 'flee' ? 'too hurt to go on' : (d.why && d.why[0]) || 'time to go home' };
    if (going && n.act !== 'retreat') { p.why = 'going down to level ' + p.want; return; }
    if (n.act === 'retreat') { p.phase = 'home'; p.why = 'retreating: ' + n.why; p.goal = 0; this.clearPaths(p); this.count(n.why); this.A.say(L, BACK_LINES, 4); return; }
    if (n.act === 'deeper') { p.want = Math.min(p.deep, p.level + 1); p.goal = 0; this.clearPaths(p); p.why = 'going down to level ' + p.want; this.stats.deeper++; return; }
    if (p.goal !== (prey ? prey.nid : 0)) { p.goal = prey ? prey.nid : 0; if (L.exp) L.exp.key = ''; }
    p.why = prey ? 'hunting a ' + prey.name + ' on level ' + p.level : 'exploring level ' + p.level;
  }
  /* expPrey: the nearest creature of the party's level, alive, not a boss, within the weaker one's power + 5, never near a character */
  private preyFor(p: Party, now: number) {
    const L = p.lead, lv = this.levelIn(p.D, L); if (!lv) return null;
    for (const [k, t] of p.ignore) if (now > t) p.ignore.delete(k);
    const cap = Math.min(this.host.power(p.lead), this.host.power(p.mate)) + 5;
    const r = this.host.preyIn(L, p.D.d.levels[lv - 1].box, cap, L.f.s.x, L.f.s.y);
    return r && !p.ignore.has(r.nid) ? r : null;
  }

  /* ---------- moving (adventurers.ts step: mode 'exp'); true: it moved ---------- */
  step(a: Adv, dt: number, now: number): boolean {
    const x = a.exp; if (!x) { this.sendHome(a); return false; }
    const p = x.party, pace = x.run ? EXPED.run : EXPED.pace;
    if (!p) return this.homeStep(a, dt, now, pace, null);
    if (!this.live(p)) { this.sendHome(a); return false; }
    if (x.role === 'lead' && this.waitMate(a, p, now)) return false;
    const D = p.D;
    if (x.role === 'mate' && p.phase !== 'shop') return this.follow(a, p, dt, now);   // expStep: the partner follows the leader there, inside and back
    if (p.phase === 'shop') return dist(a, a.home[0], a.home[1]) > .5 ? this.A.straight(a, a.home[0], a.home[1], dt, EXPED.pace, .3) : false;
    if (p.phase === 'travel') return this.outStep(a, D, dt, now, pace);
    if (p.phase === 'home') return this.homeStep(a, dt, now, pace, D);
    // inside: the leader goes down to the next level, or after the next creature (decide turns it into a fight once close)
    const lv = this.levelIn(D, a);
    if (!lv) return this.outStep(a, D, dt, now, pace);   // pushed out of the dungeon: back in
    if (p.want && lv < p.want) return this.toStair(a, D, lv - 1, 'down', dt, now, pace);
    const m = p.mate; if (m.fr.dead === null && m.exp && m.exp.party === p && m.mode !== 'fight' && (this.levelIn(D, m) !== lv || dist(m, a.f.s.x, a.f.s.y) > EXPED.partner)) return false;   // wait for the partner to catch up
    const g = p.goal ? this.host.foeAt(this.A.realmId, p.goal) : null;
    if (!g) { if (p.goal) p.goal = 0; a.thinkAt = Math.min(a.thinkAt, now + .3); return false; }
    if (dist(a, g.x, g.y) <= EXPED.near) return false;
    const r = this.levelWalk(a, D, lv - 1, g.x, g.y, dt, now, EXPED.chase, 'g' + p.goal);
    if (r === null) { p.ignore.set(p.goal, now + EXPED.ignore); p.goal = 0; return false; }   // no way to it: another
    return r;
  }
  /* expWaitMate: on the road there and back, the leader waits (up to 25 s at a time) for a partner that has fallen behind */
  private waitMate(L: Adv, p: Party, now: number) {
    if (p.phase !== 'travel' && p.phase !== 'home') return false; const m = p.mate; if (m.fr.dead !== null || !m.exp || m.exp.party !== p || now < p.noWait) return false;
    const far = dist(m, L.f.s.x, L.f.s.y) > EXPED.far || this.levelOf(m.f.s.x, m.f.s.y) !== this.levelOf(L.f.s.x, L.f.s.y); if (!far) { p.waitAt = 0; return false; }
    if (!p.waitAt) p.waitAt = now; if (now - p.waitAt < EXPED.wait) return true; p.waitAt = 0; p.noWait = now + EXPED.noWait; return false;
  }
  /* expFollow: the partner keeps close behind the leader (and helps in its fights: a creature on the leader is onFriend) */
  private follow(a: Adv, p: Party, dt: number, now: number): boolean {
    const L = p.lead; if (L.fr.dead !== null) return false;
    const d = dist(a, L.f.s.x, L.f.s.y), lv = this.levelIn(p.D, a), ll = this.levelIn(p.D, L), pace = d > 8 ? EXPED.mateFar : EXPED.pace;
    if (lv !== ll) { const r = this.walkTo(a, L.f.s.x, L.f.s.y, dt, pace, this.cfg.follow, now); return r ?? false; }
    if (!lv && !ll && d > EXPED.partner) {   // far behind on the road: along its own way (the same way), faster; ahead: it lets the leader come up
      const t = p.phase === 'travel' ? p.D.d.out : a.home;
      if (dist(a, t[0], t[1]) <= dist(L, t[0], t[1])) return false;
      return p.phase === 'travel' ? this.outStep(a, p.D, dt, now, EXPED.mateFar) : this.homeStep(a, dt, now, EXPED.mateFar, p.D);
    }
    if (d <= this.cfg.follow) return false;
    if (!lv) return this.A.straight(a, L.f.s.x, L.f.s.y, dt, pace, this.cfg.follow * .8);
    return this.levelWalk(a, p.D, lv - 1, L.f.s.x, L.f.s.y, dt, now, pace, 'f') ?? false;
  }
  /* the journey there: from where it stands to the nearest point of its way (its home to its town's hub, the hub to the mouth), along
     it, then down the mouth's stair */
  private outStep(a: Adv, D: Dun, dt: number, now: number, pace: number): boolean {
    const x = a.exp!;
    if (x.key !== 'out' || !x.path) { const P = this.wayOut(a, D); if (!P) { this.sendHome(a); return false; } this.along(a, P, 'out', now); }
    const r = this.follow1(a, dt, now, pace);
    if (r !== 'done') return r;
    return this.hop(a, D.d.levels[0].entry, now);
  }
  private wayOut(a: Adv, D: Dun): Spot[] | null {
    const w = D.d.ways[a.town]; if (!w) return null; const T = this.A.towns;
    const toHub = T && a.town === a.d.town && T.toHub[a.d.id] ? T.toHub[a.d.id] : T && T.hubs[a.town] ? [a.home, T.hubs[a.town]] : [a.home];
    return [...toHub, ...w];
  }
  private wayBack(a: Adv, D: Dun): Spot[] {
    const w = D.d.ways[a.town]; const T = this.A.towns;
    const toHub = T && a.town === a.d.town && T.toHub[a.d.id] ? T.toHub[a.d.id] : T && T.hubs[a.town] ? [a.home, T.hubs[a.town]] : [a.home];
    return w ? [...w.slice().reverse(), ...toHub.slice().reverse()] : [D.d.out, a.home];
  }
  /* a path to walk from the nearest of its points on (straight to that point first) */
  private along(a: Adv, P: Spot[], key: string, now: number) {
    const x = a.exp!; let bi = 0, bd = Infinity; P.forEach((q, i) => { const d = dist(a, q[0], q[1]); if (d < bd) { bd = d; bi = i; } });
    x.path = [[a.f.s.x, a.f.s.y], ...P.slice(bi)]; x.pi = 1; x.key = key; x.planAt = now; a.prog = { t: now, d: Infinity };
  }
  /* along its path, waypoint to waypoint; 'done' at its end. Wedged out of sight: on to the next waypoint */
  private follow1(a: Adv, dt: number, now: number, pace: number): boolean | 'done' {
    const x = a.exp!, P = x.path!; while (x.pi < P.length && dist(a, P[x.pi][0], P[x.pi][1]) <= 1) x.pi++;
    if (x.pi >= P.length) return 'done';
    const w = P[x.pi], moved = this.A.straight(a, w[0], w[1], dt, pace, .6);
    if (!moved && now - a.prog.t > 9 && !this.A.seen(a)) { a.f.s.x = w[0]; a.f.s.y = w[1]; a.f.changed = true; this.host.place(a.f); x.pi++; this.stats.unstuck++; a.prog = { t: now, d: Infinity }; }
    return moved;
  }
  /* a stair: the walker is where it leads, in one step (as a character's stair link) */
  private hop(a: Adv, to: Spot, now: number): boolean {
    const x = a.exp; a.f.s.x = to[0]; a.f.s.y = to[1]; a.f.changed = true; this.host.place(a.f); this.stats.hops++;
    if (x) { x.path = null; x.key = ''; } a.prog = { t: now, d: Infinity }; return true;
  }
  /* home: up the stairs level by level, then the way back from the mouth and home; there the walk home ends */
  private homeStep(a: Adv, dt: number, now: number, pace: number, D0: Dun | null): boolean {
    const x = a.exp!, w = this.where(a.f.s.x, a.f.s.y);
    if (w) return this.toStair(a, w.D, w.i, 'up', dt, now, pace);
    const D = D0 || this.nearest(a); if (!D) { this.doneHome(a); return false; }
    if (x.key !== 'home' || !x.path) this.along(a, this.wayBack(a, D), 'home', now);
    const r = this.follow1(a, dt, now, pace);
    if (r !== 'done') return r;
    if (!x.party) this.doneHome(a);   // the party's walk home ends with the leader's thought (expLeadThink 'home')
    return false;
  }
  private doneHome(a: Adv) { a.exp = null; this.A.arrived(a); }
  private nearest(a: Adv): Dun | null { let best: Dun | null = null, bd = Infinity; for (const D of this.dungeons) { const d = dist(a, D.d.out[0], D.d.out[1]); if (d < bd) { bd = d; best = D; } } return best; }
  /* to a level's stair (up or down) over the level's floor, and through it */
  private toStair(a: Adv, D: Dun, i: number, dir: 'up' | 'down', dt: number, now: number, pace: number): boolean {
    const L = D.d.levels[i], st = dir === 'up' ? L.up : L.down, to = dir === 'up' ? L.upTo : L.downTo; if (!st || !to) return false;
    if (dist(a, st[0], st[1]) <= EXPED.hop) return this.hop(a, to, now);
    const r = this.levelWalk(a, D, i, st[0], st[1], dt, now, pace, dir + i);
    if (r === null) { if (!this.A.seen(a)) return this.hop(a, to, now); return false; }   // no way found: where nobody sees it, it is simply through
    return r;
  }
  /* over one level's floor to a point: a search over the level's box (the game's own, smoothed), walked waypoint by waypoint, searched
     again when the goal moved; null: no way there */
  private levelWalk(a: Adv, D: Dun, i: number, gx: number, gy: number, dt: number, now: number, pace: number, key: string): boolean | null {
    const x = a.exp!; if (!x) return false;
    const end = x.path && x.path[x.path.length - 1], moved = !!end && Math.hypot(end[0] - gx, end[1] - gy) > EXPED.replan;
    if (x.key !== key || !x.path || (moved && now - x.planAt > EXPED.replanGap)) { const P = this.plan(a, D.d.levels[i].box, gx, gy); if (!P) { x.path = null; x.key = ''; return null; } x.path = P; x.pi = 1; x.key = key; x.planAt = now; a.prog = { t: now, d: Infinity }; }
    const r = this.follow1(a, dt, now, pace);
    return r === 'done' ? false : r;
  }
  private plan(a: Adv, box: number[], gx: number, gy: number): Spot[] | null {
    const G = groundOf(this.host.world(this.A.realmId)), sx = a.f.s.x, sy = a.f.s.y;
    if (G.free(sx, sy, gx, gy)) return [[sx, sy], [gx, gy]];
    const [ax, ay] = G.snap(sx, sy), [bx, by] = G.snap(gx, gy); this.stats.searches++;
    const S = this.A.SIM.newSearch({ sx: ax, sy: ay, gx: bx, gy: by, passable: G.passable, canStep: G.canStep, minCost: 1, maxNodes: EXPED.nodes, goalR: 1.5, bounds: [box[0], box[1], box[2] - 1, box[3] - 1] } as any);
    let st: string; do st = S.step(1e6); while (st === 'running');
    if (st !== 'found' || !S.path) return null;
    const tiles = smooth(S.path, G.clear);
    return [[sx, sy], ...tiles.map(([tx, ty]) => [tx + .5, ty + .5] as Spot), [gx, gy]];
  }
  /* MP-04-04e part 3: to a point on another level (a fallen one's body, the leader): down or up the stairs towards it; null: the same
     level (the caller walks there itself) */
  walkTo(a: Adv, tx: number, ty: number, dt: number, pace: number, _near: number, now = this.host.now()): boolean | null {
    const w = this.where(a.f.s.x, a.f.s.y), t = this.where(tx, ty);
    if ((!w && !t) || (w && t && w.D === t.D && w.i === t.i)) return null;
    if (!a.exp) a.exp = { party: null, role: 'home', kills0: a.rec.kills, path: null, pi: 0, key: '', planAt: 0, run: false };   // its walking state (its mode stays)
    const r = (() => {
      if (w && (!t || t.D !== w.D || t.i < w.i)) return this.toStair(a, w.D, w.i, 'up', dt, now, pace);
      if (w && t && t.i > w.i) return this.toStair(a, w.D, w.i, 'down', dt, now, pace);
      const D = t!.D;   // on the surface: to the mouth, and down
      if (dist(a, D.d.out[0], D.d.out[1]) <= EXPED.hop) return this.hop(a, D.d.levels[0].entry, now);
      return this.A.straight(a, D.d.out[0], D.d.out[1], dt, pace, .5);
    })();
    return r;
  }
  /* up the stairs out of a dungeon (a ghost on its way to a healer); null: on the surface already */
  climb(a: Adv, dt: number, pace: number): boolean | null {
    const w = this.where(a.f.s.x, a.f.s.y); if (!w) return null;
    if (!a.exp) a.exp = { party: null, role: 'home', kills0: a.rec.kills, path: null, pi: 0, key: '', planAt: 0, run: false };
    const r = this.toStair(a, w.D, w.i, 'up', dt, this.host.now(), pace);
    if (!this.where(a.f.s.x, a.f.s.y) && a.mode !== 'exp') a.exp = null;   // out: its own walk again
    return r;
  }

  /* ---------- the save: each dungeon's rest (seconds left) and counters (SIM.expRows) ---------- */
  pack(now: number) { return { d: this.dungeons.map(D => ({ k: D.d.id, rest: Math.max(0, Math.round(D.restUntil - now)), trips: D.trips, kills: D.kills })), stats: { ...this.stats }, retreats: { ...this.retreats } }; }
  unpack(s: any, now: number) {
    this.reset(); if (!s || typeof s !== 'object') return;
    if (Array.isArray(s.d)) for (const r of s.d) { const D = r && this.dungeons.find(o => o.d.id === r.k); if (!D) continue;
      D.restUntil = now + (Number.isFinite(r.rest) && r.rest > 0 ? Math.min(r.rest, this.cfg.rest) : 0); D.trips = Number.isSafeInteger(r.trips) && r.trips >= 0 ? r.trips : 0; D.kills = Number.isSafeInteger(r.kills) && r.kills >= 0 ? r.kills : 0; }
    if (s.stats && typeof s.stats === 'object') for (const k of Object.keys(this.stats) as (keyof Expeditions['stats'])[]) if (Number.isSafeInteger(s.stats[k]) && s.stats[k] >= 0) this.stats[k] = s.stats[k];
    if (s.retreats && typeof s.retreats === 'object') for (const k of Object.keys(s.retreats).slice(0, 20)) if (typeof k === 'string' && k.length < 60 && Number.isSafeInteger(s.retreats[k]) && s.retreats[k] >= 0) this.retreats[k] = s.retreats[k];
  }
  reset() { this.parties.length = 0; for (const D of this.dungeons) { D.party = null; D.restUntil = 0; D.tryAt = 0; } this.at = 0; }
}
