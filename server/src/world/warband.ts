/* The warband (docs/design/WARBAND.md; numbers, roads and words in shared/warband.js): the realm event that repeats by itself. Once a
   second, per realm: a muster that is due waits for enough people; the band gathers, marches its warpath, camps before the town, and is
   broken when its chief falls or goes home when its time is up.
     · Out of everyone's sight it is a place on a path and three numbers (fallen, need, the chief's health): no creature, no cost. While
       a living character is within CFG.near its raiders stand there: ordinary creatures of the wb:<type> spawners, never saved (passing).
     · Its size follows how many have fought it lately (alive at once) and how many ever did at one time (ranks to break, the chief's
       health): two people and fifty both get a fight.
     · What each character did (harm dealt by it or its pet, blows taken, wounds closed on another fighter) is counted. When the chief
       falls everyone over CFG.share, one character per account, is owed a share of the hoard: a roll of the band's own loot table,
       paid into the bank as soon as they are in the world, with the row that owed it in one write (claims.ts).
   The row (`warband`) holds the timetable, a band under way and the shares still owed, so a restart carries on where it was. */
import WB = require('../../../shared/warband');
import type { SimRng } from '../../../shared/game-rules-adapter';
import type { Creature, Population } from './creatures';
import type { SnapCtx } from './world';
import type { WorldSystem } from './living';
import type { Prop } from './wildcamps';

export interface WarbandChar { id: string; x: number; y: number; ghost: boolean }
export interface Owed { id: string; c: string; band: string; seed: number; until: number }
export interface WarbandHost {
  now(): number;
  pop(): Population | null;
  chars(): WarbandChar[];
  might(characterId: string): number | null;                 // how strong it is, 0 to 1 (WB.might); null: not here
  stand(x: number, y: number): boolean;
  chiefName(type: string): string;
  species(type: string): Creature['d'];
  tellAll(payload: Record<string, unknown>): void;
  tellNear(x: number, y: number, r: number, payload: Record<string, unknown>): void;
  tellOne(characterId: string, payload: Record<string, unknown>): void;
  watchers(): { key: object; x: number; y: number; send(p: object): void }[];
  pay(o: Owed): boolean;                                     // the share into its owner's bank; false: not now
  held(writer?: string): Owed[];                             // paid, but not in the database yet (claims.ts)
}
type Phase = 'muster' | 'march' | 'stand';
interface Fighter { acc: string; pts: number; at: number }
interface Member { c: Creature; i: number }
export interface Band { n: number; path: WB.Path; band: WB.Band; ph: Phase; at: number; until: number; hard: number; fallen: number; need: number; out: boolean; half: boolean; hp: number;
  who: Map<string, Fighter>; hitAt: number; list: Member[]; chief: Creature | null; low: number; lone: number; here: boolean; toldAt: number; nearAt: number; tellNow: boolean; lvl: number }
export interface WarbandSave { v: 1; n: number; next: number; last: string; rng: number; owed: [string, string, string, number, number][];
  cur: { n: number; path: string; ph: Phase; at: number; left: number; hard: number; fallen: number; need: number; out: boolean; half: boolean; hp: number; who: [string, string, number][] } | null }

/* what stands where it gathers and where it camps: the camp kit and the town kit's red banner, [sprite, dx, dy] */
const PROPS: Record<string, [string, number, number][]> = {
  orcs: [['td_banner_red', 0, 0], ['cp_fire', 1.8, 1.2], ['cp_totem', -2.2, -1.6], ['cp_tent_hide', -5, 2], ['cp_tent_hide', 2, -6], ['cp_stakes_x', 5.5, 5.5]],
  giants: [['td_banner_red', 0, 0], ['cp_fire', 1.8, 1.2], ['bones_skulls', -2, 1.4], ['cp_logseat', 3.6, 2.2], ['cp_dryrack', -5, -2]],
  lizards: [['td_banner_red', 0, 0], ['cp_fire', 1.8, 1.2], ['cp_totem', -2.2, -1.6], ['cp_hut_reed', -5.5, 2.5], ['cp_hut_reed', 2.5, -6]] };
const PROP_ID = 'warband', AFTER_RESTART = 900;   // away longer than this: the band under way has gone home
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export class Warband {
  cur: Band | null = null;
  owed: Owed[] = [];
  nextAt: number;
  private last = '';
  private n = 0;
  private lastStep: number;
  private told = new WeakMap<object, string>();
  stats = { mustered: 0, won: 0, left: 0, spawned: 0, fallen: 0, shares: 0, paid: 0, refused: 0 };
  constructor(readonly realmId: string, private host: WarbandHost, private rng: SimRng) { this.lastStep = host.now(); this.nextAt = this.lastStep + this.between(WB.CFG.first); }
  private between(r: WB.Spot) { return r[0] + this.rng() * (r[1] - r[0]); }

  /* ---------- once a second ---------- */
  step() {
    const now = this.host.now(), dt = Math.min(5, Math.max(0, now - this.lastStep)); this.lastStep = now;
    if (this.owed.length) this.settle(now);
    const chars = this.cur || now >= this.nextAt ? this.host.chars() : [];
    if (!this.cur) { if (now >= this.nextAt && chars.filter(c => !c.ghost).length >= WB.CFG.minPlayers) this.muster(); }
    else this.run(this.cur, chars, now, dt);
    this.show();
  }
  /* a band sets up its banner now (its time has come; tests: a named warpath) */
  muster(pathId?: string): Band {
    const now = this.host.now(), free = WB.PATHS.filter(p => p.town !== this.last), path = (pathId && WB.pathById(pathId)) || free[Math.floor(this.rng() * free.length)], band = WB.BANDS[path.band];
    this.last = path.town; this.stats.mustered++;
    const B = this.cur = this.blank(++this.n, path, band, now); B.until = now + WB.CFG.muster; B.hard = B.until + WB.pathLen(path) / WB.CFG.pace + WB.CFG.stand + WB.CFG.over;
    this.tell(B, WB.LINES.muster(band, WB.townName(path.town))); return B;
  }
  private blank(n: number, path: WB.Path, band: WB.Band, now: number): Band {
    return { n, path, band, ph: 'muster', at: 0, until: now, hard: now, fallen: 0, need: WB.ranksFor(band, 1), out: false, half: false, hp: 1, who: new Map(), hitAt: -1e9, list: [], chief: null, low: 0, lone: 0, here: false, toldAt: now, nearAt: now, tellNow: false, lvl: 1 };
  }
  place(B: Band): WB.Spot { return WB.at(B.path, B.at); }
  private fighters(B: Band, now: number) { let n = 0; for (const f of B.who.values()) if (now - f.at <= WB.CFG.active) n++; return n; }

  private run(B: Band, chars: WarbandChar[], now: number, dt: number) {
    const pop = this.host.pop(); if (!pop) return;
    this.reap(B, pop, now); if (this.cur !== B) return;
    const town = WB.townName(B.path.town), f = this.fighters(B, now), engaged = now - B.hitAt < WB.CFG.fought;
    if (!B.out) B.need = Math.max(B.need, WB.ranksFor(B.band, f, B.lvl));
    if (B.ph === 'muster' && now >= B.until) { B.ph = 'march'; this.tell(B, WB.LINES.march(B.band, town)); }
    else if (B.ph === 'march' && !engaged && !B.out) { B.at += WB.CFG.pace * dt; if (B.at >= WB.pathLen(B.path)) { B.at = WB.pathLen(B.path); B.ph = 'stand'; B.until = now + WB.CFG.stand; this.tell(B, WB.LINES.stand(B.band, town)); } }
    if (now >= B.hard || (B.ph === 'stand' && now >= B.until && (!engaged || now >= B.until + WB.CFG.over))) return this.end(B, 'left', WB.LINES.left(B.band, town));
    /* who is near: the raiders stand there while anyone living is */
    const [x, y] = this.place(B); let near = false, close = false;
    for (const c of chars) { if (c.ghost) continue; const d = Math.hypot(c.x - x, c.y - y); if (d <= WB.CFG.near) { near = close = true; break; } if (d <= WB.CFG.fold) close = true; }
    if (!close) { if (B.here && ++B.lone >= WB.CFG.foldAfter) this.fold(B, pop); } else B.lone = 0;
    if (near || (B.here && close)) { this.weigh(B, chars, now, x, y); this.muster2(B, pop, x, y, f, chars); }
    if (B.tellNow || now - B.toldAt >= WB.CFG.farEvery) this.tell(B);
    else if (B.here && now - B.nearAt >= WB.CFG.nearEvery) { B.nearAt = now; this.host.tellNear(x, y, WB.CFG.tellR, this.view(B)); }
  }
  /* the fallen are counted, whoever felled them; one tamed, charmed away or sunk simply leaves */
  private reap(B: Band, pop: Population, now: number) {
    let fell = 0; B.list = B.list.filter(m => { if (m.c.dead) { fell++; return false; } return !m.c.pet && pop.creatures.has(m.c); });
    if (fell) { B.fallen += fell; this.stats.fallen += fell; B.tellNow = true; }
    const c = B.chief; if (c) {
      if (c.dead) { this.won(B, now); return; }
      if (!pop.creatures.has(c)) B.chief = null;   // it comes out again, as hurt as it was
      else { if (c.hp < B.low) B.low = c.hp; else if (c.hp > B.low) c.hp = B.low; B.hp = B.low / c.max; }   // back at its banner it does not heal (creatures.ts 'return')
    }
    if (!B.out && B.fallen >= B.need) { B.out = true; this.tell(B, WB.LINES.chief(B.band, this.host.chiefName(B.band.chief))); }
    else if (!B.half && !B.out && B.fallen * 2 >= B.need) { B.half = true; this.tell(B, WB.LINES.half(B.band)); }
  }
  /* its strength follows those who fight it; before the first blow, those who have come */
  private weigh(B: Band, chars: WarbandChar[], now: number, x: number, y: number) {
    let n = 0, sum = 0; const add = (id: string) => { const m = this.host.might(id); if (m !== null) { n++; sum += m; } };
    for (const [id, f] of B.who) if (now - f.at <= WB.CFG.active) add(id);
    if (!n) for (const c of chars) if (!c.ghost && Math.hypot(c.x - x, c.y - y) <= WB.CFG.near) add(c.id);
    if (!n) return; const lvl = WB.levelFor(sum / n); if (lvl === B.lvl) return; B.lvl = lvl;
    for (const m of B.list) this.ease(m.c, lvl);   // those already on the field too, as hurt as they were
    if (B.chief) B.chief.d = WB.eased(this.host.species(B.chief.type), lvl);   // its health only ever goes up (muster2)
  }
  private ease(c: Creature, lvl: number) { const base = this.host.species(c.type), d = WB.eased(base, lvl), k = c.hp / c.max; c.d = d; c.max = d.hp; c.hp = Math.max(1, Math.round(d.hp * k)); c.changed = true; }

  /* the field: as many raiders as the fighters call for, each at its post round the banner; the first ones are simply there, later ones come up from behind */
  private muster2(B: Band, pop: Population, x: number, y: number, f: number, chars: WarbandChar[]) {
    const full = WB.aliveFor(B.band, f), want = B.out ? WB.guardFor(B.band, f, B.lvl) : Math.min(full, B.need - B.fallen), first = !B.here; B.here = true;
    let room = first ? want : Math.max(1, Math.ceil(f / 6));
    while (B.list.length < want && room-- > 0) {
      const used = new Set(B.list.map(m => m.i)); let i = 0; while (used.has(i)) i++;
      const c = this.raise(B, pop, WB.pick(B.band, this.rng()), x, y, i, first, chars); if (!c) { this.stats.refused++; break; }
      this.ease(c, B.lvl); B.list.push({ c, i });
    }
    if (B.out && !B.chief) {
      const c = this.raise(B, pop, B.band.chief, x, y, 0, true, []);
      if (c) { this.ease(c, B.lvl); B.chief = c; c.max = WB.chiefHp(f, B.lvl); c.hp = B.low = Math.max(1, Math.round(c.max * B.hp)); }
    } else if (B.chief) { const m = WB.chiefHp(f, B.lvl); if (m > B.chief.max) { const up = m - B.chief.max; B.chief.max = m; B.chief.hp += up; B.low = B.chief.hp; } }   // more people came: it has that much more in it
    for (const m of B.list) this.post(B, m.c, x, y, m.i, pop);
    if (B.chief) this.post(B, B.chief, x, y, -1, pop);
  }
  private post(B: Band, c: Creature, x: number, y: number, i: number, pop: Population) {
    const [ox, oy] = i < 0 ? [0, 0] : WB.post(i); let hx = x + ox, hy = y + oy; if (!pop.stand(hx, hy)) { hx = x; hy = y; }
    if (Math.hypot(c.home.x - hx, c.home.y - hy) > 2) c.home = { x: hx, y: hy };   // its leash and its way back follow the banner
  }
  private raise(B: Band, pop: Population, type: string, x: number, y: number, i: number, here: boolean, chars: WarbandChar[]): Creature | null {
    const spots: WB.Spot[] = []; const [ox, oy] = WB.post(i), apart = (p: WB.Spot) => chars.every(c => c.ghost || Math.hypot(c.x - p[0], c.y - p[1]) > 9);
    if (here && apart([x + ox, y + oy])) spots.push([x + ox, y + oy]);
    const [a, b] = WB.CFG.back, r = a + this.rng() * (b - a), [px, py] = WB.at(B.path, B.at - r), way = B.at >= r ? Math.atan2(py - y, px - x) : this.rng() * 6.283;
    for (let k = 0; k < 8; k++) { const t = way + (k & 1 ? 1 : -1) * Math.ceil(k / 2) * .4; spots.push([x + Math.cos(t) * r, y + Math.sin(t) * r]); }
    if (here) for (let k = 0; k < 6; k++) spots.push([x + Math.cos(k) * 3, y + Math.sin(k) * 3]);
    for (const [sx, sy] of spots) {
      if (!this.host.stand(sx, sy)) continue; const c = pop.spawnAt('wb:' + type, sx, sy); if (!c) continue;
      c.passing = true; c.raid = B; c.fedAt = 1e12; c.hidden = false; c.home = { x: x + ox, y: y + oy }; this.stats.spawned++; return c;   // passing: never saved; fedAt: it hunts no deer (altars.ts)
    }
    return null;
  }
  private fold(B: Band, pop: Population) { for (const m of B.list) pop.banish(m.c); if (B.chief) pop.banish(B.chief); B.list = []; B.chief = null; B.here = false; B.lone = 0; }

  /* creatures.ts raidIdle: a raider at rest walks to its post by the banner, at a marching pace; false: it is none of ours */
  idle(c: Creature): boolean {
    const B = this.cur; if (!B || c.raid !== B) return false;
    if (Math.hypot(c.home.x - c.s.x, c.home.y - c.s.y) > 1.2) { this.host.pop()!.walk(c, c.home.x, c.home.y, Math.min(c.d.speed, B.ph === 'march' ? WB.CFG.pace * 1.35 : 2.2)); c.act = 'marching'; } else c.act = 'standing by the banner';
    return true;
  }
  owns(c: Creature) { return !!this.cur && c.raid === this.cur; }

  /* ---------- who did what ---------- */
  /* harm to one of them: `dmg` as far as it had health for it; who: the character behind it, if any */
  struck(c: Creature, dmg: number, who: { id: string; acc: string } | null) { const B = this.cur; if (!B || c.raid !== B) return; B.hitAt = this.host.now(); if (who) this.credit(B, who, dmg); }
  taken(c: Creature, who: { id: string; acc: string }, dmg: number) { const B = this.cur; if (!B || c.raid !== B) return; B.hitAt = this.host.now(); const f = B.who.get(who.id); if (f) this.credit(B, who, dmg * WB.CFG.taken); }   // only of someone who fights: standing there to be hit is no deed
  /* a wound closed on someone else who is fighting it */
  helped(who: { id: string; acc: string }, on: string, amt: number) { const B = this.cur; if (!B || !(amt > 0) || who.id === on) return; const t = B.who.get(on); if (t && this.host.now() - t.at <= WB.CFG.active) this.credit(B, who, amt); }
  private credit(B: Band, who: { id: string; acc: string }, pts: number) {
    if (!(pts > 0)) return; let f = B.who.get(who.id);
    if (!f) { if (B.who.size >= WB.CFG.keep) return; B.who.set(who.id, f = { acc: who.acc, pts: 0, at: 0 }); }
    f.pts += pts; f.at = this.host.now();
  }

  /* ---------- the end ---------- */
  private won(B: Band, now: number) {
    const best = new Map<string, [string, number]>();   // one share for each account: its character that did the most
    for (const [id, f] of B.who) { if (f.pts < WB.shareFor(B.lvl)) { this.host.tellOne(id, { k: 'warband', ph: 'share', msg: WB.LINES.small(B.band) }); continue; } const o = best.get(f.acc); if (!o || f.pts > o[1]) best.set(f.acc, [id, f.pts]); }
    for (const [id] of best.values()) { this.owed.push({ id: B.n + ':' + id, c: id, band: B.path.band, seed: Math.floor(this.rng() * 4294967296), until: now + WB.CFG.owedFor }); this.stats.shares++; }
    this.end(B, 'won', WB.LINES.won(B.band, this.host.chiefName(B.band.chief)));
  }
  private end(B: Band, how: 'won' | 'left', msg: string) {
    const v = this.view(B), pop = this.host.pop(); this.stats[how]++; if (pop) this.fold(B, pop); this.cur = null; this.nextAt = this.host.now() + this.between(WB.CFG.gap);
    this.host.tellAll(Object.assign(v, { ph: how, msg }));
  }
  private settle(now: number) { this.owed = this.owed.filter(o => { if (now >= o.until) return false; if (!this.host.pay(o)) return true; this.stats.paid++; return false; }); }
  /* a payment that was undone is owed again */
  unpaid(o: Owed) { if (!this.owed.some(x => x.id === o.id)) this.owed.push(o); }

  /* ---------- what people are told ---------- */
  view(B: Band) {
    const now = this.host.now(); return { k: 'warband', ph: B.ph as WB.Phase, path: B.path.id, at: Math.round(B.at), fallen: Math.min(B.fallen, B.need), need: B.need, chief: B.out ? Math.round(B.hp * 100) / 100 : null, left: Math.max(0, Math.round(B.ph === 'march' ? WB.pathLen(B.path) - B.at : B.until - now)) } as Record<string, unknown>;
  }
  private tell(B: Band, msg?: string) { B.toldAt = B.nearAt = this.host.now(); B.tellNow = false; this.host.tellAll(msg ? Object.assign(this.view(B), { msg }) : this.view(B)); }
  /* for someone who enters the world while it is abroad */
  greeting() { const B = this.cur; return B ? Object.assign(this.view(B), { msg: WB.LINES[B.ph](B.band, WB.townName(B.path.town)) }) : null; }
  cry(k: number) { return this.cur ? WB.cry(this.cur.path, this.cur.ph, k) : null; }
  /* its banner and fires, where it gathers and where it camps: sent as a random camp's are (src/wildcamps.js draws them) */
  private show() {
    const B = this.cur, sig = B && B.ph !== 'march' ? B.n + B.ph : '', at = B ? this.place(B) : null;
    for (const v of this.host.watchers()) {
      const had = this.told.get(v.key) || '', want = sig && at && Math.hypot(at[0] - v.x, at[1] - v.y) <= (had === sig ? 72 : 56) ? sig : ''; if (had === want) continue;
      this.told.set(v.key, want); v.send(want ? { k: 'wildcamp', id: PROP_ID, ph: 'stands', p: PROPS[B!.path.band].map(([s, dx, dy]) => [s, at![0] + dx, at![1] + dy] as Prop) } : { k: 'wildcamp', id: PROP_ID, ph: 'gone' });
    }
  }

  /* ---------- the row ---------- */
  save(ctx?: SnapCtx): WarbandSave {
    const now = this.host.now(), left = (t: number) => Math.ceil(t - now), B = this.cur, held = this.host.held(ctx && ctx.writer), owed = this.owed.concat(held.filter(h => !this.owed.some(o => o.id === h.id)));
    return { v: 1, n: this.n, next: Math.max(0, left(this.nextAt)), last: this.last, rng: this.rng.state(), owed: owed.map(o => [o.id, o.c, o.band, o.seed, left(o.until)] as [string, string, string, number, number]),
      cur: B ? { n: B.n, path: B.path.id, ph: B.ph, at: Math.round(B.at * 10) / 10, left: left(B.until), hard: left(B.hard), fallen: B.fallen, need: B.need, out: B.out, half: B.half, hp: Math.round(B.hp * 1000) / 1000, who: [...B.who].map(([id, f]) => [id, f.acc, Math.round(f.pts)] as [string, string, number]) } : null };
  }
  restore(d: WarbandSave, away: number) {
    const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v), now = this.host.now();
    if (!d || d.v !== 1 || !Number.isSafeInteger(d.n) || d.n < 0 || !num(d.next) || !num(d.rng) || typeof d.last !== 'string' || !Array.isArray(d.owed)) throw new Error('warband row: unknown shape');
    for (const o of d.owed) if (!Array.isArray(o) || typeof o[0] !== 'string' || typeof o[1] !== 'string' || !own(WB.BANDS, o[2]) || !num(o[3]) || !num(o[4])) throw new Error('warband row: a bad share');
    const c = d.cur, path = c ? WB.pathById(c.path) : null;
    if (c && (!['muster', 'march', 'stand'].includes(c.ph) || ![c.n, c.at, c.left, c.hard, c.fallen, c.need, c.hp].every(num) || !Array.isArray(c.who) || !c.who.every(w => Array.isArray(w) && typeof w[0] === 'string' && typeof w[1] === 'string' && num(w[2])))) throw new Error('warband row: a bad band');
    this.n = d.n; this.last = d.last; this.rng.setState(d.rng); this.lastStep = now; this.nextAt = now + Math.max(0, d.next - away); this.cur = null;
    this.owed = d.owed.filter(o => o[4] > away).map(o => ({ id: o[0], c: o[1], band: o[2], seed: o[3], until: now + o[4] - away }));
    if (!c || !path) return;
    if (away > AFTER_RESTART) { this.nextAt = now + this.between(WB.CFG.gap); return; }   // the server was down for long: the band has gone home
    const B = this.cur = this.blank(c.n, path, WB.BANDS[path.band], now);   // it stood still while the server was down: people get back in and find it where it was
    Object.assign(B, { ph: c.ph, at: Math.min(Math.max(0, c.at), WB.pathLen(path)), until: now + c.left, hard: now + c.hard, fallen: c.fallen, need: c.need, out: !!c.out, half: !!c.half, hp: Math.min(1, Math.max(.01, c.hp)) });
    for (const [id, acc, pts] of c.who) B.who.set(id, { acc, pts, at: -1e9 });
  }
  snapshot() { const B = this.cur; return { next: Math.round(this.nextAt - this.host.now()), owed: this.owed.length, band: B ? Object.assign(this.view(B), { here: B.here, alive: B.list.length, fighters: B.who.size }) : null, stats: this.stats }; }
}

export function warbandSystem(of: () => Warband, note: (what: string, extra: Record<string, unknown>) => void = () => {}): WorldSystem {
  return { key: 'warband', version: 1,
    restore(saved, away) {
      if (!saved) return; if (saved.version !== 1) throw new Error('warband row: unknown version ' + saved.version);
      const w = of(); w.restore(saved.data as WarbandSave, away); note('warband restored', { realm: w.realmId, abroad: w.cur ? w.cur.path.id : null, owed: w.owed.length });
    },
    snapshot: ctx => of().save(ctx) };
}
