/* MP-04-01c — raids on the travelling merchant online (Living World step 7; docs/server/MERCHANT.md, "Raids").
   The offline game's merchant ambushes (src/ambush.js, the pure rules in src/world.js SIM.AMB_CFG, raidReady, raidWithdraw, cargoDrop,
   shareLoot) in every realm, with the bandits of Brigand's Rest (the camp's own creatures, server/src/world/creatures.ts):
     · when Tobin sets out with a full cart, the camp may send 2-3 healthy members (SIM.raidReady: at least AMB_CFG.gap apart, never
       from a cleared camp); they walk the exported way down (townsfolk.json trader.raid.path) to the ambush point on his road and
       hide there ('wait');
     · when he comes within AMB_CFG.sight of the point (or of one of them) and in sight, they rise ('strike'): he freezes a moment and
       runs, they go for him, Hale goes for them. Badly hurt with raiders on him, Tobin abandons the cart (merchant.ts): the cargo lies
       on the road as real items; if he falls, his body holds it;
     · they take it ('plunder', SIM.shareLoot: dearest first, round robin) and carry it home along the same way ('home'). What a raider
       carries is saved with the raid (living system 'raids') and falls with it if it is killed: players may fight them, ignore them or
       pick over the aftermath. The party calls it off when he gets away, too many of them are down, they have the goods, or he never
       comes (SIM.raidWithdraw);
     · near a character every blow is stepped (the creatures' own fighting, Hale's glaive, Tobin's health); with nobody near, the
       walk goes on waypoint to waypoint at the same pace and the fight is settled at once by SIM.resolveEncounter from everyone's
       own numbers (as the camps' trips, MP-04-04b), so a raid nobody sees ends as it would have.
   Not saved: a raid in progress is called off by a restart (the members walk home with what they have), as offline (ambLoad). */
import MV = require('../../../shared/movement');
import type { SimApi } from '../../../shared/game-rules-adapter';
import type { Creature, Population, Species } from './creatures';
import type { Merchant, Fighter } from './merchant';
import type { WorldSystem } from './living';

export type Spot = [number, number];
export interface RaidData { camp: string; spot: Spot; path: Spot[] }
export type RaidPhase = 'out' | 'wait' | 'strike' | 'plunder' | 'home';
export interface Member { c: Creature; home: { x: number; y: number }; post: { x: number; y: number }; i: number; walk: number; took: boolean }
export interface Raid { id: number; phase: RaidPhase; members: Member[]; start: number; t0: number; phaseAt: number; loot: string | null; why: string[]; cried: boolean }
/* what a settled fight needs of Tobin or Hale (the host works it out from their fighting profile: combat.ts playerFighter) */
export interface FightRow { atk: number; def: number; dmg: [number, number]; every: number; speed: number; d: Species }
export interface RaidHost {
  now(): number;
  pop(): Population | null;
  merchant(): Merchant | null;
  near(x: number, y: number, r: number): boolean;            // a character within r
  los(ax: number, ay: number, bx: number, by: number): boolean;
  say(c: Creature, text: string): void;
  pileAt(id: string): { x: number; y: number; n: number } | null;
  bodyOf(npcId: string, x: number, y: number, r: number): string | null;   // the remains id of his body near a point
  take(c: Creature, id: string, share: number): any[];      // a raider's share out of remains, journaled; what it took
  drop(x: number, y: number, items: any[], who: string): void;   // a fallen raider's haul on the ground, journaled
  fightRow(fr: Fighter): FightRow | null;
  blowRules(): { hit(atk: number, def: number): number; mit(v: number, D: Species, rng: () => number): number } | null;
  struck(fr: Fighter, dmg: number, by: Creature | null): void;   // a blow from a settled fight on Tobin or Hale (merchant.hurt)
  validItem(it: any): boolean;
  event(x: number, y: number, payload: object): void;
}

export const RAIDS = {
  version: 1,
  tick: 1,              // seconds between two looks at the raid as a whole (ambTick: every half second offline)
  out: .75, back: .55,  // ambWalk: the species' speed × .75 out, × .55 home
  arrive: 1.6,          // a waypoint or the post is reached this close
  post: 2.5,            // ambTick: in position
  outMax: 120,          // ambTick: a party still not in position after this long waits where it is
  home: 4,              // home again this close to where it set out from
  take: 1.3,            // a raider takes its share this close to the goods
  find: 10,             // ambTick: his body counts within AMB_CFG.reach + this of the point
  live: 46,             // a character this close to the fight: it is stepped blow by blow (creatures.ts SEEN_RADIUS)
  maxCarry: 40,         // items one raider carries at most (a save row is cut there)
};
const STRIKE_LINES = ['Your cargo or your life!', 'Hold it right there, merchant!', 'Now! Take the cart!'];
const TAKE_LINES = ['Grab it and go!', 'That is ours now.', 'Load up, quick!'];
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export class Raids {
  raid: Raid | null = null;
  at: number | null = null;   // world clock second the next raid may go (null: not scheduled yet)
  private n = 0;
  private lastAt = 0;
  readonly carry = new Map<string, any[]>();   // creature id → what it carries
  lastWhy = '';
  stats = { raids: 0, strikes: 0, drops: 0, robbed: 0, escaped: 0, lost: 0, kills: 0, fruitless: 0, settled: 0, carriedFell: 0, called: 0 };
  constructor(readonly realmId: string, readonly data: RaidData, private SIM: SimApi, private host: RaidHost, private rng: () => number) {}
  private get cfg() { return this.SIM.AMB_CFG; }
  get spot() { return { x: this.data.spot[0], y: this.data.spot[1] }; }
  private schedule(first: boolean) { const g = first ? this.cfg.first : this.cfg.gap; this.at = this.host.now() + g[0] + this.rng() * (g[1] - g[0]); }
  private camp() { const p = this.host.pop(); return p ? p.camps.get(this.data.camp) || null : null; }
  private alive(c: Creature) { const p = this.host.pop(); return !!p && !c.dead && p.creatures.has(c); }

  /* ---------- ambOnDepart: the merchant sets out ---------- */
  departed() {
    if (this.raid) return; const cp = this.camp(), p = this.host.pop(), m = this.host.merchant(); if (!cp || !p || !m) return;
    if (this.at === null) this.schedule(true);
    const def = cp.def, mem: Creature[] = [];
    for (const c of p.creatures) if (c.sp.camp === def.id && !c.dead && !c.pet && !c.trip && !c.raid && c.state === 'idle' && !c.target && c.hp >= c.max * .9 && Math.hypot(c.s.x - def.x, c.s.y - def.y) < 30) mem.push(c);
    const es = m.hale, hf = m.fighterOf(es), go = this.SIM.raidReady({ now: this.host.now(), at: this.at, members: mem.length, cargo: m.cargoValue(), leaving: true,
      escortNear: !!es && !!hf && hf.dead === null && Math.hypot(es.s.x - m.tobin.s.x, es.s.y - m.tobin.s.y) < 12, cleared: !!cp.cleared }, this.cfg);
    this.lastWhy = go.why; if (!go.go) return;
    this.start(mem.slice(0, this.cfg.size), go.why);
  }
  private start(mem: Creature[], why: string) {
    const sp = this.spot, p = this.host.pop()!, now = this.host.now();
    const R: Raid = { id: ++this.n, phase: 'out', members: [], start: mem.length, t0: now, phaseAt: now, loot: null, why: [why], cried: false };
    mem.forEach((c, i) => {
      let post = { x: sp.x + ((i % 3) - 1) * 1.7, y: sp.y + (i % 2 ? -1.2 : 1) * (1 + (i >> 1)) }; if (!p.stand(post.x, post.y)) post = { x: sp.x, y: sp.y };
      const m: Member = { c, home: { x: c.home.x, y: c.home.y }, post, i: 0, walk: 0, took: false };
      c.raid = R; c.home = { x: post.x, y: post.y }; p.reveal(c); c.leader = null; c.anchor = null; c.state = 'idle';   // the post is its home for the raid (ambStart)
      R.members.push(m);
    });
    this.raid = R; this.stats.raids++; this.schedule(false);
    this.host.event(sp.x, sp.y, { k: 'raid', ph: 'out', n: mem.length });
  }
  private phase(R: Raid, ph: RaidPhase, why?: string) { if (R.phase === ph) return; R.phase = ph; R.phaseAt = this.host.now(); if (why) R.why.unshift(why); if (R.why.length > 6) R.why.length = 6; }
  private member(c: Creature) { const R = this.raid; return R && c.raid === R ? R.members.find(m => m.c === c) || null : null; }

  /* ---------- a raider at rest near someone (creatures.ts raidIdle): walk out, lie in wait, plunder, walk home ---------- */
  idle(c: Creature): boolean {
    const m = this.member(c), p = this.host.pop(); if (!m || !p) { if (c.raid) c.raid = undefined; return false; }
    const R = this.raid!, d = c.d;
    if (R.phase === 'wait') { if (this.walkTo(m, m.post, d.speed * RAIDS.out)) return true; if (!c.hidden) p.conceal(c); c.act = 'lying in wait'; return true; }
    if (R.phase === 'out' || R.phase === 'strike') { c.act = R.phase === 'out' ? 'raid (out)' : 'raid'; this.walkOut(m, d.speed * RAIDS.out); return true; }
    if (R.phase === 'plunder') {
      const pile = R.loot ? this.host.pileAt(R.loot) : null; c.act = 'plundering';
      if (!pile || !pile.n || m.took) { c.act = 'guarding the haul'; return true; }
      if (Math.hypot(pile.x - c.s.x, pile.y - c.s.y) > RAIDS.take) { p.walk(c, pile.x, pile.y, d.speed * .6); return true; }
      this.takeShare(m); return true;
    }
    c.act = 'raid (home)'; this.walkHome(m, d.speed * RAIDS.back); return true;
  }
  /* down the way to the ambush point, then to its post (live) */
  private walkOut(m: Member, spd: number) {
    const path = this.data.path;
    if (m.i < path.length) { const g = path[m.i]; if (Math.hypot(g[0] - m.c.s.x, g[1] - m.c.s.y) < RAIDS.arrive) { m.i++; return; } this.host.pop()!.walk(m.c, g[0], g[1], spd); return; }
    this.walkTo(m, m.post, spd);
  }
  private walkTo(m: Member, g: { x: number; y: number }, spd: number) {
    if (Math.hypot(g.x - m.c.s.x, g.y - m.c.s.y) <= RAIDS.arrive) return false;
    if (m.i < this.data.path.length) { this.walkOut(m, spd); return true; }
    this.host.pop()!.walk(m.c, g.x, g.y, spd); return true;
  }
  /* back up the way (from the waypoint it last reached), then home */
  private walkHome(m: Member, spd: number) {
    const path = this.data.path, p = this.host.pop()!;
    if (m.i > 0) { const g = path[Math.min(m.i, path.length) - 1]; if (Math.hypot(g[0] - m.c.s.x, g[1] - m.c.s.y) < RAIDS.arrive) { m.i--; return; } p.walk(m.c, g[0], g[1], spd); return; }
    if (Math.hypot(m.home.x - m.c.s.x, m.home.y - m.c.s.y) > RAIDS.home * .5) p.walk(m.c, m.home.x, m.home.y, spd);
  }
  /* far from everyone: waypoint to waypoint at the same pace (camp trips' tripAdvance) */
  private hop(m: Member, dt: number, home: boolean) {
    const p = this.host.pop()!, path = this.data.path, c = m.c; m.walk += dt * c.d.speed * (home ? RAIDS.back : RAIDS.out) * MV.MOVE_SCALE;
    for (let k = 0; k < 64; k++) {
      const g = home ? (m.i > 0 ? { x: path[Math.min(m.i, path.length) - 1][0], y: path[Math.min(m.i, path.length) - 1][1] } : m.home) : (m.i < path.length ? { x: path[m.i][0], y: path[m.i][1] } : m.post);
      const dd = Math.hypot(g.x - c.s.x, g.y - c.s.y); if (m.walk < dd) return;
      m.walk -= dd; if (!p.setDown(c, g.x, g.y)) { m.walk = 0; }
      if (home ? m.i > 0 : m.i < path.length) { m.i += home ? -1 : 1; continue; }
      m.walk = 0; return;   // there: the time it lies in wait is no head start for the way home (it used to be home again at once)
    }
  }
  private takeShare(m: Member) {
    const R = this.raid!, left = R.members.filter(o => this.alive(o.c) && !o.took).length; if (!R.loot) return;
    const got = this.host.take(m.c, R.loot, Math.max(1, left)); m.took = true;
    if (got.length) { const l = this.carry.get(m.c.id) || []; for (const it of got) if (l.length < RAIDS.maxCarry) l.push(it); this.carry.set(m.c.id, l); this.stats.robbed += got.length;
      if (this.host.near(m.c.s.x, m.c.s.y, 26)) this.host.say(m.c, TAKE_LINES[Math.floor(this.rng() * TAKE_LINES.length)]); }
  }
  private done(m: Member) {
    const R = this.raid, c = m.c; c.raid = undefined; c.home = { x: m.home.x, y: m.home.y }; c.anchor = null; if (c.state === 'idle' || c.state === 'return') c.state = 'idle';
    const p = this.host.pop(); if (p) p.reveal(c);
    if (R) R.members = R.members.filter(o => o !== m);
  }

  /* ---------- the raid as a whole, once a second (ambTick) ---------- */
  tick() {
    const now = this.host.now(); if (now - this.lastAt < RAIDS.tick) return; const dt = Math.min(5, now - this.lastAt); this.lastAt = now;
    if (this.at === null && this.camp()) this.schedule(true);
    const R = this.raid, p = this.host.pop(), M = this.host.merchant(); if (!R || !p) return;
    const before = R.members.length;
    R.members = R.members.filter(m => { if (this.alive(m.c) && m.c.raid === R) return true; if (m.c.dead || !p.creatures.has(m.c)) this.stats.lost++; else m.c.raid = undefined; return false; });
    if (!R.members.length) return this.end(R, before ? 'all fallen' : 'all home');
    if (R.phase !== 'wait') for (const m of R.members) if (m.c.hidden) p.reveal(m.c);   // only lying in wait hides
    for (const m of R.members) if (!p.live(m.c) && (m.c.state === 'idle' || m.c.state === 'return')) {   // nobody near: it walks on unseen
      if (m.c.state === 'return') m.c.state = 'idle';
      if (R.phase === 'out' || R.phase === 'wait' || R.phase === 'strike') this.hop(m, dt, false); else if (R.phase === 'home') this.hop(m, dt, true);
      else if (R.phase === 'plunder' && !m.took) this.takeShare(m);
    }
    const tob = M ? M.tobin : null, up = !!M && M.tobinUp, sp = this.spot, alive = R.members.length, fit = R.members.filter(m => m.c.hp >= m.c.max * this.cfg.hurt).length;
    const tDist = up && tob ? Math.hypot(tob.s.x - sp.x, tob.s.y - sp.y) : Infinity, travel = !!M && M.st.phase === 'travel';
    if (R.phase === 'home') {
      for (const m of R.members.slice()) if (Math.hypot(m.home.x - m.c.s.x, m.home.y - m.c.s.y) < RAIDS.home && (m.c.state === 'idle' || m.c.state === 'return')) this.done(m);
      if (!R.members.length) this.end(R, 'all home'); return;
    }
    if (R.phase === 'out') {
      const there = (m: Member) => m.i >= this.data.path.length && Math.hypot(m.post.x - m.c.s.x, m.post.y - m.c.s.y) < RAIDS.post;
      if (R.members.every(there) || now - R.phaseAt > RAIDS.outMax) { this.phase(R, 'wait', 'in position'); for (const m of R.members) if (there(m)) p.conceal(m.c); }
      else if (up && travel && tDist < this.cfg.sight && fit * 2 >= R.start) this.strike(R);   // he got there first: go for him anyway
      return;
    }
    if (R.phase === 'wait') {
      if (up && travel && tob && (tDist < this.cfg.sight || R.members.some(m => Math.hypot(tob.s.x - m.c.s.x, tob.s.y - m.c.s.y) < this.cfg.sight)) && R.members.some(m => this.host.los(m.c.s.x, m.c.s.y, tob.s.x, tob.s.y))) return this.strike(R);
      const why = this.SIM.raidWithdraw({ phase: 'wait', start: R.start, alive, fit, waited: now - R.phaseAt }, this.cfg); if (why) { this.stats.fruitless++; this.home(R, why); } return;
    }
    if (R.phase === 'strike') this.fight(R);
    if (!this.raid) return;
    if (R.phase === 'strike' && !R.loot && M && !M.tobinUp) { const b = this.host.bodyOf(M.data.id, sp.x, sp.y, this.cfg.reach + RAIDS.find); if (b) { R.loot = b; this.stats.kills++; } }   // Tobin is dead: rob the body
    if (R.phase === 'strike' && !R.loot && M && M.st.lost) { R.loot = M.st.lost.id; this.stats.drops++; }   // the cart was dropped
    const pile = R.loot ? this.host.pileAt(R.loot) : null, plunder = pile ? pile.n : 0, carrying = R.members.some(m => m.took && (this.carry.get(m.c.id) || []).length > 0), takers = R.members.filter(m => !m.took).length;
    const why = this.SIM.raidWithdraw({ phase: R.phase, start: R.start, alive, fit, merchantDist: tDist, merchantSafe: up && !!tob && p.prot(tob.s.x, tob.s.y), plunder: takers ? plunder : 0, carrying }, this.cfg);
    if (why) { if (why === 'he got away') this.stats.escaped++; return this.home(R, why); }
    if (R.phase === 'strike' && plunder > 0) {
      this.phase(R, 'plunder', pile && M && !M.tobinUp && R.loot !== (M.st.lost && M.st.lost.id) ? 'Tobin is dead: rob the body' : 'the cart is ours');
      for (const m of R.members) if (tob && m.c.target === tob.nid) { m.c.target = 0; m.c.state = 'idle'; }
    }
  }
  /* ambStrike: they rise and go for him; he freezes a moment and runs */
  private strike(R: Raid) {
    const M = this.host.merchant()!, p = this.host.pop()!, t = M.tobin; this.phase(R, 'strike', 'Tobin in sight'); this.stats.strikes++; M.shock();
    for (const m of R.members) { p.reveal(m.c); if (m.c.state === 'idle' || m.c.state === 'return') { m.c.state = 'stalk'; m.c.target = t.nid; m.c.anchor = { x: m.c.s.x, y: m.c.s.y }; m.c.why = 'raiding the merchant'; } }
    const lead = R.members[0].c; this.host.say(lead, STRIKE_LINES[Math.floor(this.rng() * STRIKE_LINES.length)]);
    this.host.event(t.s.x, t.s.y, { k: 'raid', ph: 'strike', a: lead.nid, t: t.nid });
  }
  /* the fight: stepped blow by blow while anyone is near (creatures.ts, merchant.ts, world.ts); with nobody near, settled at once */
  private fight(R: Raid) {
    const M = this.host.merchant(), p = this.host.pop()!; if (!M || !M.tobinUp) return;
    const t = M.tobin, h = M.hale, near = this.host.near(t.s.x, t.s.y, RAIDS.live) || R.members.some(m => this.host.near(m.c.s.x, m.c.s.y, RAIDS.live));
    for (const m of R.members) if ((m.c.state === 'idle' || m.c.state === 'return') && Math.hypot(t.s.x - m.c.s.x, t.s.y - m.c.s.y) < this.cfg.reach) { m.c.state = 'stalk'; m.c.target = t.nid; m.c.anchor = { x: m.c.s.x, y: m.c.s.y }; }   // back at its post after a fight: at him again
    if (near) return;
    const rules = this.host.blowRules(); if (!rules) return;
    const tf = M.fighterOf(t)!, hf = M.fighterOf(h), tr = this.host.fightRow(tf); if (!tr) return;
    const ids = new Map<string, Creature>(), rows: any[] = [];
    for (const m of R.members) { const c = m.c, d = c.d; ids.set(c.id, c); rows.push({ id: c.id, side: 'a', hp: c.hp, max: c.max, atk: d.atk || 40, def: d.def || 30, dmg: d.dmg || [1, 2], every: (d.tele || .6) + (d.rec || 1.2), speed: d.speed || 3, flee: d.flee || 0, timid: false, target: 'tobin', d }); }
    rows.push({ id: 'tobin', side: 'b', hp: tf.hp, max: tf.max, atk: tr.atk, def: tr.def, dmg: tr.dmg, every: tr.every, speed: tr.speed, flee: 0, timid: true, target: null, d: tr.d });
    const hr = hf && hf.dead === null && h && Math.hypot(h.s.x - t.s.x, h.s.y - t.s.y) < this.cfg.escortR ? this.host.fightRow(hf) : null;
    if (hr && hf) rows.push({ id: 'hale', side: 'b', hp: hf.hp, max: hf.max, atk: hr.atk, def: hr.def, dmg: hr.dmg, every: hr.every, speed: hr.speed, flee: 0, timid: false, target: R.members[0].c.id, d: hr.d });
    const res = this.SIM.resolveEncounter(rows, { rng: this.rng, hit: rules.hit, mit: (v: number, f: any) => rules.mit(v, f.d, this.rng) }, this.SIM.PATROL_CFG);
    this.stats.settled++; let escaped = false;
    const by = (id: string | null) => (id && ids.get(id)) || null;
    for (const r of res.rows) {
      if (r.id === 'tobin' || r.id === 'hale') {
        const fr = r.id === 'tobin' ? tf : hf!, lost = Math.max(0, fr.hp - r.hp); if (!lost && r.out !== 'dead') continue;
        this.host.struck(fr, r.out === 'dead' ? fr.hp : lost, by(r.killer) || R.members[0].c);   // a raider's blow: badly hurt, he drops the cart (merchant.ts hurt)
        if (r.id === 'tobin' && r.out === 'fled' && fr.dead === null && !M.st.lost) escaped = true;
        continue;
      }
      const c = ids.get(r.id)!; if (c.dead) continue;
      if (r.out === 'dead') { p.kill(c, null); continue; }
      if (r.hp < c.hp) c.lastHurt = p.now; c.hp = Math.max(1, Math.min(c.max, r.hp)); c.target = 0; c.state = 'idle';
    }
    if (escaped && this.raid === R) { this.stats.escaped++; this.home(R, 'he got away'); }
  }
  private home(R: Raid, why: string) {
    const M = this.host.merchant(); this.phase(R, 'home', why);
    for (const m of R.members) { m.c.home = { x: m.home.x, y: m.home.y }; const p = this.host.pop(); if (p) p.reveal(m.c); if (M && m.c.target === M.tobin.nid) { m.c.target = 0; m.c.state = 'idle'; } if (m.c.state === 'idle') m.c.anchor = null; }
  }
  private end(R: Raid, why: string) {
    if (this.raid !== R) return; R.why.unshift(why); this.raid = null;
    for (const m of R.members.slice()) this.done(m);
    const sp = this.spot; this.host.event(sp.x, sp.y, { k: 'raid', ph: 'over', why });
  }
  /* is a raid on the road now (Tobin does not go back for his goods while it is) */
  get on() { return !!this.raid && this.raid.phase !== 'home'; }
  /* how many of the raid are on him now (SIM.cargoDrop) */
  onHim(nid: number) { const R = this.raid; return R ? R.members.filter(m => m.c.target === nid && (m.c.state === 'stalk' || m.c.state === 'tele' || m.c.state === 'rec')).length : 0; }
  /* a raider left the world (creatures.ts creatureGone): killed, what it carries falls with it (ambSave: lies in its remains) */
  gone(c: Creature, died: boolean) {
    const l = this.carry.get(c.id); this.carry.delete(c.id);
    if (!l || !l.length) return;
    if (died) { this.host.drop(c.s.x, c.s.y, l, c.id); this.stats.carriedFell += l.length; return; }
    const cp = this.camp(); if (cp) { this.host.drop(cp.def.x + 1.5, cp.def.y + 1.5, l, c.id); this.stats.carriedFell += l.length; }   // gone without dying (banished, pulled back): left at the camp, never vanished
  }

  /* ---------- the save (living system 'raids'): when the next raid may go, the counters, what each raider carries ---------- */
  pack() {
    const now = this.host.now(), carry: { id: string; items: any[] }[] = [];
    for (const [id, items] of this.carry) if (items.length) carry.push({ id, items: items.slice(0, RAIDS.maxCarry) });
    return { v: RAIDS.version, in: this.at === null ? null : Math.max(0, Math.round(this.at - now)), stats: Object.assign({}, this.stats),
      raid: this.raid ? { phase: this.raid.phase, members: this.raid.members.map(m => ({ id: m.c.id, hx: m.home.x, hy: m.home.y })) } : null, carry };
  }
  /* back: a raid in progress is called off (its members walk home), what they carry is theirs again; a carrier no longer in the
     world leaves its goods at the camp (ambLoad). Returns what was read back. */
  unpack(s: any) {
    this.raid = null; this.at = null; this.carry.clear();
    const res = { carried: 0, members: 0, dropped: 0, atCamp: 0 }; if (!s || typeof s !== 'object' || s.v !== RAIDS.version) return res;
    const now = this.host.now(), p = this.host.pop();
    if (fin(s.in) && s.in >= 0) this.at = now + Math.min(s.in, 86400);
    if (s.stats && typeof s.stats === 'object') for (const k of Object.keys(this.stats) as (keyof Raids['stats'])[]) if (fin(s.stats[k]) && s.stats[k] >= 0) this.stats[k] = s.stats[k];
    const byId = new Map<string, Creature>(); if (p) for (const c of p.creatures) byId.set(c.id, c);
    const seen = new Set<string>();
    for (const row of Array.isArray(s.carry) ? s.carry : []) {
      if (!row || typeof row.id !== 'string' || seen.has(row.id) || !Array.isArray(row.items)) { res.dropped++; continue; } seen.add(row.id);
      const items = row.items.filter((it: any) => this.host.validItem(it)).slice(0, RAIDS.maxCarry); res.dropped += row.items.length - items.length; if (!items.length) continue;
      const c = byId.get(row.id);
      if (c && !c.dead) { this.carry.set(c.id, items); res.carried += items.length; }
      else { const cp = this.camp(); if (cp) { this.host.drop(cp.def.x + 1.5, cp.def.y + 1.5, items, row.id); res.atCamp += items.length; } else res.dropped += items.length; }
    }
    const list = s.raid && Array.isArray(s.raid.members) ? s.raid.members : [];
    if (list.length && p) {
      const R: Raid = { id: ++this.n, phase: 'home', members: [], start: list.length, t0: now, phaseAt: now, loot: null, why: ['called off by a restart'], cried: false };
      for (const r of list) {
        const c = r && typeof r.id === 'string' ? byId.get(r.id) : undefined; if (!c || c.dead || c.raid || !fin(r.hx) || !fin(r.hy)) { res.dropped++; continue; }
        c.raid = R; c.home = { x: r.hx, y: r.hy }; R.members.push({ c, home: { x: r.hx, y: r.hy }, post: { x: c.s.x, y: c.s.y }, i: this.nearestWay(c), walk: 0, took: (this.carry.get(c.id) || []).length > 0 }); res.members++;
      }
      if (R.members.length) this.raid = R;
    }
    return res;
  }
  /* the waypoint of the way down nearest to where it stands (a party called off walks back up from there) */
  private nearestWay(c: Creature) { let bi = 0, bd = Infinity; this.data.path.forEach((q, i) => { const d = Math.hypot(q[0] - c.s.x, q[1] - c.s.y); if (d < bd) { bd = d; bi = i; } }); return bi + 1; }
}

/* the living system: one row per realm (key 'raids'), restored after the population (the carriers must be in the world) */
export function raidsSystem(raids: () => Raids | null, note: (what: string, extra: Record<string, unknown>) => void = () => {}): WorldSystem {
  return { key: 'raids', version: RAIDS.version,
    restore(saved) {
      const R = raids(); if (!R) return;
      if (!saved) { R.unpack(null); return; }
      if (saved.version !== RAIDS.version) throw new Error('raids row: unknown version ' + saved.version);
      note('raids restored', R.unpack(saved.data));
    },
    snapshot: () => { const R = raids(); return R ? R.pack() : null; } };
}
