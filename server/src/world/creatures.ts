/* Server Creatures v1 — the wildlife and monsters of Anniabreen, owned by the server.
   What runs here is the offline game's creature life (src/ecology.js ecoIdle / ecoThink / spawnTick and src/game.js aiMon), for
   the part that exists online before combat does:
     · population: the game's own spawners (server/data/population.json, exported from the build by tools/export-world.py) fill
       at their own pace (the species' respawn time), out of every player's sight, on open ground, never on protected (town)
       ground; packs and herds spawn together behind a leader; graveyards raise extra dead at night and let them sink at dawn;
     · the world clock: one time of day for everyone, from the wall clock (src/world.js SIM.newClock: a 120-minute day), so day
       and night creatures keep their hours;
     · idle life: roaming inside the territory by activity hours (active, resting, asleep), packs following their leader;
     · senses and choices (every ~0.45 s): sight and hearing by the rules (SIM.senseRange / SIM.detect: darkness, night vision,
       sleep), line of sight on the game's own sight-blocking tiles; timid animals bolt from players who come too close;
       hostile and territorial creatures (SIM factions) notice players and stalk them — chase to striking distance and hold —
       until the player leaves the pursuit limit, the leash or their sight, then walk home;
     · combat (Server Combat v1, aiMon): at striking distance the stalk becomes the game's telegraph (the species' wind-up time),
       strike (resolved by server/src/world/combat.ts through the host) and recovery; a struck creature turns on its attacker
       (timid ones bolt), one with a retreat rule runs when badly hurt, a creature that gets home unhurt for a while heals, and
       a creature at 0 health dies once and leaves its spawner a vacancy; ghosts are ignored;
     · tiers: only creatures near a player think and move (the cells within ACTIVE_RADIUS of someone); the rest wait unchanged.
   Movement is the game's creature step: the axis-separated slide on the shared collision plus protected ground, with the
   sidestep when blocked, MOVE_SCALE and the game's 8-way facing. Nothing a client sends reaches this file.
   Since Server Living World step 1 (docs/server/LIVING_WORLD.md) the population is the realm's, not the first player's: it is
   made when the server boots, every creature carries the offline game's stable actor id (mon:rat:42), and pack() / unpack()
   save and restore it as the offline save's own creature rows (SIM.packCreatures / unpackCreatures), with each spawner's time
   to its next spawn and the dice. A restart ends fights, as a reload does offline, but a thinned region stays thin and refills
   at its own pace, including for the time the server was down. settle() finishes the business of creatures nobody is near. */
import fs = require('node:fs');
import path = require('node:path');
import zlib = require('node:zlib');
import crypto = require('node:crypto');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import type { SimApi, SimClock, SimFactions, SimRng, SimCamp } from '../../../shared/game-rules-adapter';
import type { Terrain } from './terrain';
import { PET, type PetState } from './pets';
import { CONJURE, type SummonState } from './conjure';

export interface Species {
  n: string; size: number; hp: number; speed: number; aggro: number; leash: number; reach?: number;
  cls?: string;   // MP-05-02b: 'animal' for the game's animals (game.js SPECIES_CLASS, isAnimal: the skinning knife's beast bonus)
  atk?: number; def?: number; dmg?: number[]; tele?: number; rec?: number; armor?: number; ar?: number; str?: number; dex?: number; diff?: number;
  ward?: number; ranged?: number; keep?: number; aoe?: number;
  /* MP-05-09, the dungeon bosses (game.js aiMon / monStrike): a broken ward re-forms wardEvery seconds later; a second, ranged
     attack (a bolt) at whoever stands out of reach but within range; loot: rare drops by chance (game.js killMon) */
  wardEvery?: number; ranged2?: { dmg: number[]; range: number; tele: number; magic?: number };
  /* MP-05-06: magic numbers (game.js MON): the circle of a creature's own ranged spell (the ash wisp's fire), its Resisting
     Spells (else diff − 15) and its mind for a Mindburst (else 20 + 0.6 diff) */
  magic?: number; resist?: number; int?: number;
  /* MP-05-03b: venom (game.js MON poison: [tier, chance]), rolled on a blow of its own that wounds a character */
  poison?: [number, number];
  loot?: Record<string, number[]>; purse?: number[]; rare?: [string, number][];
  skin?: Record<string, [number, number]>;   // MP-05-04b: what carving its remains gives (game.js MON skin), camping.ts
  f?: string; hours?: string; temper?: string; hear?: number; terr?: number; pur?: number; flight?: number; social?: string; grp?: number[];
  resp?: number; cour?: number; nv?: number; night?: boolean; flee?: number; boss?: boolean;
}
export interface SpawnerDef { key: string; type: string; x: number; y: number; r: number; max: number; nightMax?: number; pack?: number; region?: string; camp?: string; boss?: boolean; delay?: number }
/* MP-04-04a: a camp (src/ecology.js ecoGenerate): members when full, seconds a cleared camp stays silent, seconds between returns after */
export interface CampDef { id: string; name: string; x: number; y: number; cap: number; recover: number; trickle: number; kind?: string }
export interface PopulationData { build: string; world: string; species: Record<string, Species>; spawners: SpawnerDef[]; camps: CampDef[]; sightBlock: Uint8Array; ground: Uint8Array; W: number; H: number }

export function loadPopulation(repoRoot: string, terrain: Terrain): PopulationData {
  const dir = path.join(repoRoot, 'server', 'data');
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'population.json'), 'utf8'));
  const ground = zlib.gunzipSync(fs.readFileSync(path.join(dir, 'ground.bin.gz')));
  if (crypto.createHash('sha256').update(ground).digest('hex') !== m.groundSha256) throw new Error('server/data/ground.bin.gz does not match population.json — run python3 tools/export-world.py');
  if (m.world !== terrain.hash) throw new Error(`population.json was exported for world ${m.world}, the terrain is ${terrain.hash} — run python3 tools/export-world.py`);
  if (ground.length !== terrain.world.W * terrain.world.H) throw new Error('ground mask size differs from the world');
  for (const s of m.spawners) if (!m.species[s.type]) throw new Error('spawner ' + s.key + ': unknown species ' + s.type);
  const camps: CampDef[] = Array.isArray(m.camps) ? m.camps : [], campIds = new Set(camps.map(c => c.id));
  for (const s of m.spawners) if (s.camp && !campIds.has(s.camp)) throw new Error('spawner ' + s.key + ': unknown camp ' + s.camp + ' — run python3 tools/export-world.py');
  const sightBlock = new Uint8Array(64); for (const t of m.sightBlock) sightBlock[t] = 1;
  return { build: m.build, world: m.world, species: m.species, spawners: m.spawners, camps, sightBlock, ground: new Uint8Array(ground), W: terrain.world.W, H: terrain.world.H };
}

/* what the creature system needs from the world loop */
export interface PlayerView { nid: number; s: { x: number; y: number }; speed: number; ghost: boolean; hidden?: boolean }   // hidden (MP-05-08a): unseen, as a ghost is unhunted
export interface CreatureHost {
  nextNid(): number;
  /* MP-04-04a: a camp's last member died (ecology.js ecoCampCleared): those near hear it fall silent */
  campCleared?(realmId: string, camp: CampDef & { clears: number }): void;
  /* stable actor ids (SIM.newIds, the realm's saved counter): a new one, or one read back from a save (false: already taken) */
  actorId(realmId: string, prefix: string): string;
  claimId(realmId: string, id: string): boolean;
  releaseId(realmId: string, id: string): void;
  place(c: Creature): void;
  unplace(c: Creature): void;
  playersNear(realmId: string, x: number, y: number, r: number, fn: (p: PlayerView) => void): void;
  playerByNid(nid: number): PlayerView | null;
  creaturesNear(realmId: string, x: number, y: number, r: number, fn: (c: Creature) => void): void;
  activeCreatures(realmId: string, r: number, fn: (c: Creature) => void): void;
  /* combat: a creature's blow lands on a character (resolved by the world with the shared rules); events go to those in view.
     dmg: another damage range than the species' own (a boss's bolt, MP-05-09); magic: the bolt is a spell of that circle (MP-05-06) */
  creatureStrikes(c: Creature, playerNid: number, dmg?: number[], magic?: number): void;
  event(realmId: string, x: number, y: number, payload: object): void;
  /* MP-05-07: a pet's owner (null: not in the world, or a ghost), and a pet's blow at a creature (resolved by the world) */
  petOwner?(c: Creature): PlayerView | null;
  petStrikes?(c: Creature, t: Creature): void;
  /* MP-05-06b, the summons (conjure.ts): a wild summon's next victim (a creature's or its caster's nid, 0: none), whether that victim
     still counts, and a summon's blow ('melee') or bolt ('ranged') at a creature or at its caster (resolved by the world) */
  conjuredPick?(c: Creature): number;
  conjuredVictim?(c: Creature, nid: number): { x: number; y: number } | null;
  conjuredStrikes?(c: Creature, nid: number, how: 'melee' | 'ranged'): void;
}

export type CreatureState = 'idle' | 'stalk' | 'tele' | 'rec' | 'flee' | 'return';
export interface Creature {
  kind: 'creature'; nid: number; id: string; realmId: string; type: string; sp: Spawner; d: Species;
  s: { x: number; y: number; sect: number }; home: { x: number; y: number };
  hp: number; max: number; speed: number; changed: boolean; cell: number; slot: number;
  state: CreatureState; act: string; target: number; threat: number; fleeUntil: number; fleeT0: number; preyTired: number;
  wx: number; wy: number; wt: number; wStuck: number; thinkAt: number; leader: Creature | null; seenAt: number; why: string;
  st: number; lastHurt: number; ward: number; fleeDone: boolean; dead: boolean;
  /* MP-05-09 (game.js aiMon): the attack being wound up (a blow, a boss's area slam, a boss's bolt), where a bolt is aimed, when a
     broken ward re-forms and when the next bolt may come */
  mode: 'melee' | 'aoe' | 'r2'; aim: { x: number; y: number }; wardAt: number; r2At: number;
  liveTick: number; lone: number;   // the last tick it was stepped (near a character), and how long it has been unsettled with nobody near
  /* MP-05-02 (weapon procs, SF.PROC): timed statuses and bleeds a character's weapon left on it (wfx), its crowd-control
     diminishing returns (ccr), until when a Paralyzing Blow holds it and a Hamstring slows it (on this population's clock), and
     the cooldowns of the weapon it fights with (SF.MON_WPN). Not saved: all of it lasts seconds. */
  wfx?: any; ccr?: any; rootUntil?: number; slowUntil?: number; pcd?: any;
  movedAt?: number;   // MP-05-02b: when it last moved (population clock): the scimitar's moving cut (game.js t.movedAt)
  /* MP-05-06b: Inflict Poison (SF.poisonOnto on the population's clock; src: the caster's nid). Not saved: it lasts seconds. */
  poison?: { tier: number; ticks: number; next: number; src: number };
  /* MP-05-06b: boons, hexes and Ward of Protection on it (server/src/world/magic.ts Statuses, population clock). Not saved. */
  mg?: { mods?: any; armor?: { v: number; until: number } | null; bindEnd?: number };
  /* MP-05-07 (server/src/world/pets.ts): a tamed creature's master and orders (a pet never thinks like the wild: petAct), and until
     when a creature being tamed holds still (game.js m.taming). Pets are saved with their owner, never with the population. */
  pet?: PetState; held?: number;
  /* MP-05-06b (server/src/world/conjure.ts): a summon is a pet that carries its spell's numbers; never saved */
  summon?: SummonState;
  /* MP-05-07b: Herding (game.js m.lured): walking to a spot on the population's clock, until it is hurt or the time is up. Not saved. */
  lured?: { x: number; y: number; t0: number; until: number; arrived?: boolean };
  /* MP-05-10 (server/src/world/quests.ts, game.js tutSpawn): a practice creature of an optional quest's drill, raised for one
     character on that step: its own name, softer blows (soft: the damage range), town ground under its feet, an empty body,
     and never saved. Only its owner's own weapon earns the step. */
  practice?: { owner: string; key: string; soft: [number, number]; name: string };
}
/* the population's row in game.world_state (key 'population', version 1) */
export interface PopulationSave { v: 1; world: string; rows: unknown[][]; timers: Record<string, number>; rng: number; camps?: Record<string, CampSave> }
/* MP-04-04a: a camp's record, its times as seconds from the save (left until recovery begins, left until the next return) */
export interface CampSave { ever: boolean; cleared: boolean; rec?: number; next?: number; clears: number }
export interface Restored { restored: number; dropped: number; why: Record<string, number>; owed: number }
interface Spawner extends SpawnerDef { n: number; next: number; cp?: Camp }
type Camp = SimCamp & { def: CampDef };

const STEP = MV.STEP, MOVE_SCALE = MV.MOVE_SCALE;
export const ACTIVE_RADIUS = 56;          // tiles: creatures this close to a player live; farther ones wait (src/tiers.js A/B tiers, simplified)
const SPAWN_GAP = 22, BOOT_GAP = 12;      // no spawning within this distance of a player (ecology.js ECO_SPAWN_GAP)
const SINK_GAP = 18;                      // extra night dead sink only this far from everyone
const THINK_TICKS = 9;                    // ~0.45 s between looks (ecoThink)
const SPAWN_EVERY = 20;                   // spawners are checked once a second
const PLAYER_FACTION = 'adventurers';
export const SETTLE_AFTER = 30;           // seconds unsettled with nobody near before a creature is simply home, healed and idle
const OWED_MAX = 8;                       // respawn turns a spawner can be owed for time the server was down
export const BOLT_SPEED = 14;             // tiles a second: a boss's bolt flies to where it was aimed (game.js monStrike, 'r2')
export const BOLT_EVERY = 5;              // seconds between a boss's bolts (game.js monStrike: m.r2At = GT + 5)
export const BOLT_DODGE = 1.1;            // a bolt hits only a target still within this of where it was aimed

/* the world clock: hour of day from wall-clock seconds since EPOCH, by SIM.newClock (a 120-minute day, 09:00 at the epoch) */
export const CLOCK_EPOCH_MS = Date.UTC(2026, 10, 28);
export interface Clock { hour(): number; period(): string; dark(): number; dayMinutes: number }
export function worldClock(SIM: SimApi, now: () => number = Date.now): Clock {
  const c: SimClock = SIM.newClock({ dayMinutes: SIM.CLOCK.dayMinutes, offset: SIM.CLOCK.startHour });
  const t = () => (now() - CLOCK_EPOCH_MS) / 1000;
  return { hour: () => c.hourAt(t()), period: () => c.periodAt(t()), dark: () => SIM.lightAt(c.hourAt(t())).dark, dayMinutes: c.dayMinutes };
}
/* a pet's own spawner: never filled, never counted, never saved (a pet is saved with its owner) */
const petSpawner = (type: string): Spawner => ({ key: 'pet:' + type, type, x: 0, y: 0, r: 0, max: 0, n: 0, next: 0 });
const isNight = (period: string) => period === 'night' || period === 'deepnight' || period === 'sunset';

export class Population {
  readonly creatures = new Set<Creature>();
  readonly byNid = new Map<number, Creature>();
  readonly spawners: Spawner[];
  /* bolts in flight (MP-05-09): they land even if nobody is near the boss any more, then hit or are dodged */
  readonly bolts: { c: Creature; nid: number; x: number; y: number; at: number }[] = [];
  private rng: SimRng;
  private factions: SimFactions;
  private t = 0;           // simulation seconds since this population started
  private ticks = 0;
  /* MP-04-04a: the camps (SIM.newCamp on this population's clock): a cleared camp stays silent for its recovery time, then its
     members come back one every trickle seconds until it is full (ecology.js spawnTick, ecoKilled, ecoLeft) */
  readonly camps = new Map<string, Camp>();
  stats = { spawned: 0, sunk: 0, active: 0, thinks: 0, stalking: 0, fleeing: 0, strikes: 0, killed: 0, settled: 0, blasts: 0, bolts: 0, campsCleared: 0, campsRecovered: 0, campReturns: 0 };
  get now() { return this.t; }

  constructor(readonly realmId: string, private terrain: Terrain, private data: PopulationData, private SIM: SimApi, private clock: Clock, private host: CreatureHost, seed = 1999) {
    this.rng = SIM.stream(seed, 'creatures:' + realmId);
    this.factions = SIM.newFactions(SIM.FACTION_RULES);
    this.spawners = data.spawners.map(s => Object.assign({}, s, { n: 0, next: 0 }));
    for (const d of data.camps || []) this.camps.set(d.id, this.newCamp(d));
    for (const s of this.spawners) if (s.camp) s.cp = this.camps.get(s.camp);
  }
  private newCamp(d: CampDef, saved?: Parameters<SimApi['newCamp']>[1]): Camp { return Object.assign(this.SIM.newCamp({ id: d.id, cap: d.cap, recover: d.recover, trickle: d.trickle }, saved), { def: d }); }
  /* a camp's member came into the world: every return after a clearance is a replenishment (counted back in from a save: not) */
  private campJoined(s: Spawner) {
    const cp = s.cp; if (!cp) return; const ev = cp.spawned(this.t);
    if (ev) { this.stats.campReturns++; if (ev === 'recovered') this.stats.campsRecovered++; }
  }
  /* a camp's member left: died (its last death clears the camp) or left without dying (sank at dawn, tamed, banished) */
  private campLeft(s: Spawner, died: boolean) {
    const cp = s.cp; if (!cp) return;
    if (!died) { cp.removed(); return; }
    if (cp.died(this.t) === 'cleared') { this.stats.campsCleared++; if (this.host.campCleared) this.host.campCleared(this.realmId, Object.assign({}, cp.def, { clears: cp.clears })); }
  }
  /* what a camp is doing now (tests, /api/ready): members, cap, cleared, seconds until members start coming back */
  campInfo(id: string) {
    const cp = this.camps.get(id); if (!cp) return null;
    return { id, alive: cp.alive, cap: cp.cap, cleared: cp.cleared, clears: cp.clears, quietFor: cp.cleared && cp.clearedAt !== null ? Math.max(0, cp.clearedAt + cp.recover - this.t) : 0 };
  }

  /* footing: the shared collision plus protected ground (game.js canStand for kind 'mon') */
  stand(x: number, y: number) {
    if (!COL.canStand(this.terrain.world, x, y)) return false;
    const fx = Math.floor(x), fy = Math.floor(y); return !(this.data.ground[fy * this.data.W + fx] & 1);
  }
  prot(x: number, y: number) { const fx = Math.floor(x), fy = Math.floor(y); return fx >= 0 && fy >= 0 && fx < this.data.W && fy < this.data.H && (this.data.ground[fy * this.data.W + fx] & 1) === 1; }
  private noSpawn(x: number, y: number) { const fx = Math.floor(x), fy = Math.floor(y); return fx < 0 || fy < 0 || fx >= this.data.W || fy >= this.data.H || (this.data.ground[fy * this.data.W + fx] & 3) !== 0; }
  /* game.js los: no sight-blocking tile on the line, sampled every quarter tile (MP-05-06b: nor a Wall of Stone, fieldBlocksSight) */
  los(ax: number, ay: number, bx: number, by: number) {
    const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / .25), w = this.terrain.world, fld = !!(w.fld && w.fld.size);
    for (let i = 1; i < n; i++) { const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n; if (this.data.sightBlock[COL.tileAt(w, Math.floor(x), Math.floor(y))]) return false; if (fld && COL.fieldAt(w, x, y) === 2) return false; }
    return true;
  }
  /* a pet walks where its owner walks: protected (town) ground keeps out only the wild (game.js canStand: kind 'mon') */
  petStand(x: number, y: number) { return COL.canStand(this.terrain.world, x, y); }
  private foot(c: Creature, x: number, y: number) { return c.pet || c.practice ? this.petStand(x, y) : this.stand(x, y); }   // MP-05-10: a practice drill stands in the yard, on town ground
  private moveBy(c: Creature, dx: number, dy: number) {
    let moved = 0;
    if (dx && this.foot(c, c.s.x + dx, c.s.y)) { c.s.x += dx; moved += Math.abs(dx); }
    if (dy && this.foot(c, c.s.x, c.s.y + dy)) { c.s.y += dy; moved += Math.abs(dy); }
    return moved;
  }
  /* aiMon's step: toward (or away from) a point at a fraction of the species' speed, sidestepping when blocked */
  private stepTo(c: Creature, tx: number, ty: number, spd: number, away = false) {
    if (c.rootUntil && c.rootUntil > this.t) return 0;   // game.js aiMon step: a Paralyzing Blow holds it where it stands (MP-05-02)
    if (c.slowUntil && c.slowUntil > this.t) spd *= .75;   // a Hamstring: three quarters of its pace
    let dx = tx - c.s.x, dy = ty - c.s.y; if (away) { dx = -dx; dy = -dy; }
    const l = Math.hypot(dx, dy); if (l < .05) return 0;
    const s = Math.min(away ? Infinity : l, spd * MOVE_SCALE * STEP);
    let mv = this.moveBy(c, dx / l * s, dy / l * s); if (mv < s * .3) mv += this.moveBy(c, -dy / l * s, dx / l * s);
    c.speed = Math.max(c.speed, mv / STEP); c.s.sect = MV.facing(c.s.sect, dx / l, dy / l) ?? c.s.sect;
    return mv;
  }
  private face(c: Creature, tx: number, ty: number) { const dx = tx - c.s.x, dy = ty - c.s.y, l = Math.hypot(dx, dy); if (l > .05) c.s.sect = MV.facing(c.s.sect, dx / l, dy / l) ?? c.s.sect; }

  private activity(c: Creature, period: string) { return this.SIM.activityOf(c.d.hours || 'always', period); }
  /* would this creature go after a player? (ecology.js ecoEnemy against the adventurers' faction) */
  enemyOfPlayers(d: Species) {
    if (d.temper === 'timid' || d.temper === 'passive') return false;
    const f = d.f || 'wildlife';
    if (d.temper === 'territorial') return !this.factions.friendly(f, PLAYER_FACTION) && f !== PLAYER_FACTION;
    return this.factions.hostile(f, PLAYER_FACTION);
  }

  /* ---------- spawning (ecology.js spawnTick / ecoSpot) ---------- */
  private spot(s: Spawner, boot: boolean): [number, number] | null {
    for (let k = 0; k < 14; k++) {
      const x = s.x + (this.rng() - .5) * 2 * s.r, y = s.y + (this.rng() - .5) * 2 * s.r;
      if (this.noSpawn(x, y) || !this.stand(x, y)) continue;
      const gap = s.boss ? 4 : boot ? BOOT_GAP : SPAWN_GAP; let seen = false;
      this.host.playersNear(this.realmId, x, y, gap, () => { seen = true; }); if (seen) continue;
      let crowd = false; this.host.creaturesNear(this.realmId, x, y, 1.2, () => { crowd = true; }); if (crowd) continue;
      return [x, y];
    }
    return null;
  }
  private born(s: Spawner, x: number, y: number, sect: number, hx: number, hy: number, leader: Creature | null, id?: string, own?: Species): Creature {
    const d = own || this.data.species[s.type];
    const c: Creature = { kind: 'creature', nid: this.host.nextNid(), id: id || this.host.actorId(this.realmId, 'mon:' + s.type), realmId: this.realmId, type: s.type, sp: s, d,
      s: { x, y, sect }, home: { x: hx, y: hy }, hp: d.hp, max: d.hp, speed: 0, changed: true, cell: -1, slot: -1,
      state: 'idle', act: 'idle', target: 0, threat: 0, fleeUntil: 0, fleeT0: 0, preyTired: 0, wx: hx, wy: hy, wt: 0, wStuck: 0, thinkAt: 0, leader, seenAt: -99, why: '',
      st: 0, lastHurt: -99, ward: d.ward || 0, fleeDone: false, dead: false, mode: 'melee', aim: { x, y }, wardAt: 0, r2At: 0, liveTick: -1, lone: 0 };
    this.creatures.add(c); this.byNid.set(c.nid, c); this.host.place(c); s.n++; return c;
  }
  /* one spawn at a spawner: a creature, or its pack behind a leader, up to the cap. Returns how many came. */
  private spawnInto(s: Spawner, boot: boolean, cap: number): number {
    const at = this.spot(s, boot); if (!at) return 0; const [x, y] = at;
    const n = Math.min(s.pack || 1, cap - s.n); let leader: Creature | null = null;
    for (let i = 0; i < n; i++) {
      const px = x + i * .8, py = y + i * .5, ok = this.stand(px, py);
      const c = this.born(s, ok ? px : x, ok ? py : y, Math.floor(this.rng() * 8), x, y, leader);
      if (!leader && n > 1) leader = c;
      this.stats.spawned++; this.campJoined(s);
    }
    return n;
  }
  private capOf(s: Spawner, night: boolean) { return night && s.nightMax ? s.nightMax : s.max; }
  private respOf(s: Spawner) { return s.delay || ((this.data.species[s.type].resp || 90) * (.6 + this.rng() * .8)); }
  spawnTick(boot = false) {
    const night = isNight(this.clock.period());
    for (const s of this.spawners) {
      const cap = this.capOf(s, night);
      if (s.n >= cap || (!boot && this.t < s.next)) continue;
      if (s.cp && !s.cp.canSpawn(this.t)) continue;   // MP-04-04a: a cleared camp stays silent, then trickles back
      s.next = this.t + this.respOf(s);
      this.spawnInto(s, boot, cap);
    }
  }
  /* one creature of a spawner's species at a given point (tests, and later game-master tools); null if it cannot stand there */
  spawnAt(key: string, x: number, y: number): Creature | null {
    const s = this.spawners.find(o => o.key === key); if (!s || !this.stand(x, y)) return null;
    return this.born(s, x, y, 0, x, y, null);
  }
  /* MP-05-10 (game.js tutSpawn): a practice creature of drill `key` for one character, at a point it can stand on (town ground
     too), with the drill's life, name and soft blows. Its spawner never fills by itself (max 0); it is never saved (pack). */
  practiceAt(key: string, x: number, y: number, o: { owner: string; hp: number; soft: [number, number]; name: string }): Creature | null {
    const s = this.spawners.find(v => v.key === 'tut:' + key); if (!s || !this.petStand(x, y)) return null;
    const c = this.born(s, x, y, Math.floor(this.rng() * 8), x, y, null);
    c.hp = c.max = Math.max(1, o.hp); c.practice = { owner: o.owner, key, soft: o.soft, name: o.name }; return c;
  }
  /* a saved place is rounded to 0.1 m (SIM.packCreatures): a creature that stood just inside a collider's edge comes back on the
     nearest standable point that rounds to the same saved place, instead of being sent home (v0.94) */
  private nudge(x: number, y: number): [number, number] | null {
    for (const d of [.04, .02]) for (const [ox, oy] of [[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, d], [d, -d], [-d, -d]]) if (this.stand(x + ox, y + oy)) return [x + ox, y + oy];
    return null;
  }
  clear() { for (const c of [...this.creatures]) this.remove(c); }
  /* MP-05-09d: a called creature pulled back (a bowl's bound daemon after its time): gone like a creature that sank */
  banish(c: Creature) { if (!this.creatures.has(c)) return false; this.remove(c); return true; }   // left without dying: no clearance
  /* boot: fill every spawner (the game's boot fill), a few passes so packs and crowded spawners settle */
  fill() { for (let k = 0; k < 4; k++) this.spawnTick(true); }
  private remove(c: Creature, died = false) { this.creatures.delete(c); this.byNid.delete(c.nid); c.sp.n--; this.campLeft(c.sp, died); this.host.unplace(c); this.host.releaseId(this.realmId, c.id); for (const o of this.creatures) if (o.leader === c) o.leader = null; }
  /* at dawn the extra dead that rose for the night sink, out of everyone's sight (ecoSinkTick) */
  private sinkTick() {
    if (isNight(this.clock.period())) return;
    for (const s of this.spawners) {
      if (!s.nightMax || s.n <= s.max) continue;
      for (const c of this.creatures) {
        if (c.sp !== s || c.state !== 'idle') continue;
        let seen = false; this.host.playersNear(this.realmId, c.s.x, c.s.y, SINK_GAP, () => { seen = true; }); if (seen) continue;
        this.remove(c); this.stats.sunk++; break;
      }
    }
  }

  /* ---------- one 50 ms tick ---------- */
  step() {
    this.t += STEP; this.ticks++;
    if (this.ticks % SPAWN_EVERY === 0) { this.spawnTick(false); this.sinkTick(); }
    const period = this.clock.period(), dark = this.clock.dark();
    let active = 0;
    this.host.activeCreatures(this.realmId, ACTIVE_RADIUS, c => {
      active++; c.liveTick = this.ticks; c.lone = 0; const x0 = c.s.x, y0 = c.s.y, sp0 = c.speed, sect0 = c.s.sect; c.speed = 0;
      if (c.pet) this.petAct(c);   // MP-05-07: a pet does as its owner says
      else if (c.held && c.held > this.t && c.state !== 'tele' && c.state !== 'rec') c.act = 'held';   // game.js aiMon: a creature being tamed holds still
      else if (c.lured && this.lureAct(c)) { /* MP-05-07b: herded, it walks where it was sent */ }
      else {
        if (this.t >= c.thinkAt) { c.thinkAt = this.t + THINK_TICKS * STEP + (c.nid % 10) * .01; this.think(c, period, dark); this.stats.thinks++; }
        this.act(c, period);
      }
      this.separate(c);
      c.changed = c.s.x !== x0 || c.s.y !== y0 || c.s.sect !== sect0 || (c.speed === 0) !== (sp0 === 0);
      if (c.s.x !== x0 || c.s.y !== y0) { c.movedAt = this.t; this.host.place(c); }
    });
    this.stats.active = active;
    if (this.bolts.length) this.boltsLand();
  }
  /* bolts land (game.js monStrike 'r2'): on a target still alive and within BOLT_DODGE of the aim, else dodged */
  private boltsLand() {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i]; if (b.at > this.t) continue; this.bolts.splice(i, 1);
      const p = this.host.playerByNid(b.nid), r2 = b.c.d.ranged2;
      if (p && !p.ghost && !p.hidden && r2 && Math.hypot(p.s.x - b.x, p.s.y - b.y) < BOLT_DODGE) { this.stats.strikes++; this.host.creatureStrikes(b.c, b.nid, r2.dmg, r2.magic); }
      else this.host.event(this.realmId, b.x, b.y, { k: 'dodged', a: b.c.nid, t: b.nid, x: b.x, y: b.y });
    }
  }

  /* creatures do not stand inside each other: a gentle push apart (ecology.js ecoSeparate) */
  private separate(c: Creature) {
    this.host.creaturesNear(this.realmId, c.s.x, c.s.y, .7, o => {
      if (o === c) return; const dx = c.s.x - o.s.x, dy = c.s.y - o.s.y, l = Math.hypot(dx, dy);
      if (l > 1e-6 && l < .7) this.moveBy(c, dx / l * .02, dy / l * .02); else if (l <= 1e-6) this.moveBy(c, (c.nid % 2 ? .02 : -.02), 0);
    });
  }
  /* look, listen, choose (ecoThink, for players: flee, stalk, or carry on) */
  private think(c: Creature, period: string, dark: number) {
    const d = c.d, act = this.activity(c, period);
    const sense = { sight: d.aggro, hear: d.hear || d.aggro * .6, nightVision: d.nv || 0 };
    const ctx = { dark, activity: act, alert: this.t - c.seenAt < 8 };
    const rng = this.SIM.senseRange(sense, ctx); const reach = Math.max(rng.sight, rng.hear, d.flight || 0) + .5;
    const enemy = this.enemyOfPlayers(d); let fleeFrom: PlayerView | null = null, fleeD = Infinity, chase: PlayerView | null = null, chaseD = Infinity;
    if (c.state === 'tele' || c.state === 'rec') return;   // an attack in progress runs its course
    this.host.playersNear(this.realmId, c.s.x, c.s.y, reach, p => {
      if (p.ghost || p.hidden) return; const dd = Math.hypot(p.s.x - c.s.x, p.s.y - c.s.y);   // MP-05-08a: game.js ecoSeesPlayer, Hiding
      const sensed = this.SIM.detect(sense, ctx, dd, { los: dd <= rng.sight && this.los(c.s.x, c.s.y, p.s.x, p.s.y), moving: p.speed > 1.2, noisy: false, hidden: false });
      if (!sensed) return; c.seenAt = this.t;
      if (d.temper === 'timid' && dd < (d.flight || 6) && dd < fleeD) { fleeFrom = p; fleeD = dd; }
      if (enemy && !this.prot(p.s.x, p.s.y) && !(d.temper === 'territorial' && dd > d.aggro * (act === 'sleep' ? .5 : 1)) && dd < chaseD) { chase = p; chaseD = dd; }
    });
    if (fleeFrom) { const p = fleeFrom as PlayerView; if (c.state !== 'flee') { c.fleeT0 = this.t; c.fleeUntil = this.t + 5 + this.rng() * 3; } c.state = 'flee'; c.threat = p.nid; c.target = 0; c.why = 'startled by a player'; this.callPack(c, null); return; }
    if (chase && (c.state === 'idle' || c.state === 'return' || c.state === 'stalk')) { const p = chase as PlayerView; c.state = 'stalk'; c.target = p.nid; c.why = d.temper === 'territorial' ? 'defends its ground' : 'enemy in sight'; this.callPack(c, p); }
  }
  /* a pack or herd acts together: followers take up their leader's quarry or flight (ecoIdle's leader rule) */
  private callPack(c: Creature, p: PlayerView | null) {
    const L = c.leader || c;
    for (const o of this.creatures) {
      if (o === c || (o.leader !== L && o !== L)) continue;
      if (p && o.state !== 'flee' && o.state !== 'tele' && o.state !== 'rec') { o.state = 'stalk'; o.target = p.nid; o.why = 'with its pack'; }
      else if (!p && c.state === 'flee' && o.state === 'idle') { o.state = 'flee'; o.threat = c.threat; o.fleeT0 = this.t; o.fleeUntil = this.t + 5 + this.rng() * 3; o.why = 'its herd bolted'; }
    }
  }

  private act(c: Creature, period: string) {
    const d = c.d, homeD = Math.hypot(c.s.x - c.home.x, c.s.y - c.home.y);
    switch (c.state) {
      case 'stalk': {
        const p = this.host.playerByNid(c.target);
        const pursuit = d.pur || d.leash;
        if (!p || p.ghost || p.hidden || homeD > pursuit || this.prot(p.s.x, p.s.y)) { c.state = 'return'; c.target = 0; c.why = !p || p.hidden ? 'lost its quarry' : p.ghost ? 'its quarry died' : homeD > pursuit ? 'too far from home' : 'its quarry reached safe ground'; break; }
        const dd = Math.hypot(p.s.x - c.s.x, p.s.y - c.s.y), reach = d.reach || 1.2;
        if (!(dd < d.leash) || !this.los(c.s.x, c.s.y, p.s.x, p.s.y)) { c.state = 'return'; c.target = 0; c.why = 'lost sight'; break; }
        if (d.ward && d.wardEvery && !(c.ward > 0) && this.t > c.wardAt) {   // aiMon: a boss's broken ward re-forms while it fights
          c.wardAt = this.t + d.wardEvery; c.ward = d.ward; this.host.event(this.realmId, c.s.x, c.s.y, { k: 'ward', a: c.nid, ward: c.ward });
        }
        if (d.ranged && d.keep && dd < d.keep - .5) { this.stepTo(c, p.s.x, p.s.y, d.speed, true); c.act = 'keeping its distance'; break; }
        const r2 = d.ranged2;
        if (r2 && dd > reach + .5 && dd <= r2.range && this.t > c.r2At) {   // aiMon: out of reach but within range, a boss winds up its bolt
          c.state = 'tele'; c.st = this.t; c.mode = 'r2'; c.aim = { x: p.s.x, y: p.s.y }; this.face(c, p.s.x, p.s.y); c.act = 'winding up a bolt';
          this.host.event(this.realmId, c.s.x, c.s.y, { k: 'tele', a: c.nid, t: p.nid, dur: r2.tele, mode: 'r2' }); break;
        }
        if (dd <= reach * .92) {   // aiMon: in reach and in sight, the wind-up starts (a boss with an area blow slams the ground)
          c.state = 'tele'; c.st = this.t; c.mode = d.aoe ? 'aoe' : 'melee'; c.aim = { x: p.s.x, y: p.s.y }; this.face(c, p.s.x, p.s.y); c.act = 'winding up';
          this.host.event(this.realmId, c.s.x, c.s.y, c.mode === 'aoe' ? { k: 'tele', a: c.nid, t: p.nid, dur: d.tele || .6, mode: 'aoe', r: d.aoe } : { k: 'tele', a: c.nid, t: p.nid, dur: d.tele || .6 }); break;
        }
        this.stepTo(c, p.s.x, p.s.y, d.speed); c.act = 'chasing'; break;
      }
      case 'tele': {
        const p = this.host.playerByNid(c.target); if (p && c.mode !== 'aoe') this.face(c, p.s.x, p.s.y);
        if (c.mode === 'r2' && d.ranged2) {   // the bolt flies to where it was aimed; it lands later (bolts) and hits only a target still there
          if (this.t - c.st < d.ranged2.tele) break;
          c.state = 'rec'; c.st = this.t; c.act = 'striking'; c.mode = 'melee'; c.r2At = this.t + BOLT_EVERY; this.stats.bolts++;
          const flight = Math.hypot(c.aim.x - c.s.x, c.aim.y - c.s.y) / BOLT_SPEED;
          this.bolts.push({ c, nid: c.target, x: c.aim.x, y: c.aim.y, at: this.t + flight });
          this.host.event(this.realmId, c.s.x, c.s.y, { k: 'bolt', a: c.nid, t: c.target, x: +c.aim.x.toFixed(2), y: +c.aim.y.toFixed(2), flight: +flight.toFixed(3) }); break;
        }
        if (c.mode === 'aoe' && d.aoe) {   // game.js monStrike: the slam strikes every living character within its radius, once each
          if (this.t - c.st < (d.tele || .6)) break;
          c.state = 'rec'; c.st = this.t; c.act = 'striking'; c.mode = 'melee'; this.stats.blasts++;
          this.host.event(this.realmId, c.s.x, c.s.y, { k: 'blast', a: c.nid, r: d.aoe });
          const hit: number[] = []; this.host.playersNear(this.realmId, c.s.x, c.s.y, d.aoe, v => { if (!v.ghost && !v.hidden && Math.hypot(v.s.x - c.s.x, v.s.y - c.s.y) <= d.aoe!) hit.push(v.nid); });
          for (const nid of hit) { this.stats.strikes++; this.host.creatureStrikes(c, nid); }
          break;
        }
        if (this.t - c.st >= (d.tele || .6)) {
          c.state = 'rec'; c.st = this.t; c.act = 'striking';
          // the blow lands only on a target still alive, in reach (with the game's small grace) and in sight: a sidestep beats it
          if (p && !p.ghost && !p.hidden && Math.hypot(p.s.x - c.s.x, p.s.y - c.s.y) <= (d.reach || 1.2) + .35 && this.los(c.s.x, c.s.y, p.s.x, p.s.y)) { this.stats.strikes++; this.host.creatureStrikes(c, p.nid); }
          else this.host.event(this.realmId, c.s.x, c.s.y, { k: 'whiff', a: c.nid, t: c.target });
        }
        break;
      }
      case 'rec': {   // recovery: the species' recover time (a creature fights at its natural stamina, so the stamina term is 1)
        if (this.t - c.st >= (d.rec || 1.2)) { const p = this.host.playerByNid(c.target); c.state = p && !p.ghost && !p.hidden ? 'stalk' : 'return'; if (c.state === 'return') c.target = 0; }
        c.act = 'recovering'; break;
      }
      case 'flee': {
        const p = this.host.playerByNid(c.threat); const safe = (d.flight || 6) + 6;
        const dd = p ? Math.hypot(p.s.x - c.s.x, p.s.y - c.s.y) : Infinity;
        if (!p || (this.t > c.fleeUntil && dd > safe) || dd > safe * 1.8) { c.state = 'return'; c.threat = 0; c.why = 'safe again'; break; }
        const x0 = c.s.x, y0 = c.s.y;
        let fs = d.speed * .85;   // a badly wounded fighter limps
        if (d.temper === 'timid') {   // prey: one short burst under a character's run, then slower than a walk (shared/movement.js preyFlee, as the game)
          const since = this.t - c.fleeT0, fresh = !(c.preyTired > this.t); if (!fresh || since >= MV.PREY.burstT) c.preyTired = this.t + MV.PREY.rest;
          fs = MV.preyFlee(d.speed, since, fresh, c.hp < c.max * .5);
        }
        this.stepTo(c, p.s.x, p.s.y, fs, true);
        if (Math.hypot(c.s.x - x0, c.s.y - y0) < .01) this.stepTo(c, c.home.x, c.home.y, Math.min(d.speed, fs * 1.1));     // cornered: break for home
        c.act = 'fleeing'; break;
      }
      case 'return': {
        if (homeD < 1.2) { c.state = 'idle'; c.act = 'idle'; c.why = ''; c.fleeDone = false; if (this.t - c.lastHurt > 8) { c.hp = c.max; c.ward = c.d.ward || 0; } break; }
        const x0 = c.s.x, y0 = c.s.y; this.stepTo(c, c.home.x, c.home.y, d.speed);
        if (Math.hypot(c.s.x - x0, c.s.y - y0) < .002) { c.wStuck += STEP; if (c.wStuck > 4) { c.home = { x: c.s.x, y: c.s.y }; c.wStuck = 0; } }   // cannot get home from here: this is home now
        c.act = 'returning'; break;
      }
      default: this.idle(c, period);
    }
  }
  /* ecoIdle: follow the leader, sleep, or roam the territory by activity hours */
  private idle(c: Creature, period: string) {
    const d = c.d, act = this.activity(c, period); const L = c.leader;
    if (L && this.creatures.has(L)) {
      const ox = ((c.nid % 3) - 1) * 1.6, oy = 1.4 + (c.nid % 2) * .8, gx = L.s.x + ox, gy = L.s.y + oy, dd = Math.hypot(gx - c.s.x, gy - c.s.y);
      if (dd > 1.2) this.stepTo(c, gx, gy, d.speed * (dd > 5 ? .75 : .4)); c.act = 'following'; return;
    }
    if (act === 'sleep') { c.act = 'asleep'; return; }
    const rad = (d.terr || 12) * (act === 'active' ? 1 : .3) * (d.night && act === 'active' ? 1.6 : 1);
    if (!c.wt || this.t > c.wt || c.wStuck > 2) {
      c.wt = this.t + (act === 'active' ? 4 + this.rng() * 8 : 9 + this.rng() * 12); c.wStuck = 0;
      let ok = false;
      for (let k = 0; k < 6 && !ok; k++) { const x = c.home.x + (this.rng() - .5) * 2 * rad, y = c.home.y + (this.rng() - .5) * 2 * rad; if (this.stand(x, y)) { c.wx = x; c.wy = y; ok = true; } }
      if (!ok) { c.wx = c.s.x; c.wy = c.s.y; }
    }
    const dd = Math.hypot(c.wx - c.s.x, c.wy - c.s.y);
    if (dd > .4) { const x0 = c.s.x, y0 = c.s.y; this.stepTo(c, c.wx, c.wy, d.speed * (act === 'active' ? .35 : .22)); if (Math.hypot(c.s.x - x0, c.s.y - y0) < .002) c.wStuck += STEP; c.act = act === 'active' ? 'roaming' : 'resting'; }
    else c.act = act === 'active' ? 'idle' : 'resting';
  }

  /* damage from a character's blow (game.js damageMon / killMon / provoke / ecoHurt). Returns true when it killed the creature. */
  hurt(c: Creature, dmg: number, from: PlayerView): boolean {
    if (c.dead) return false; c.lastHurt = this.t; c.seenAt = this.t;
    c.hp -= dmg;
    if (c.hp <= 0) { c.hp = 0; c.dead = true; this.stats.killed++; this.remove(c, true); return true; }   // dies once; the spawner refills at its pace
    const d = c.d;
    if (d.temper === 'timid' || (d.flee && c.hp / c.max < d.flee && !c.fleeDone)) {   // prey bolts; a creature with a retreat rule runs when badly hurt
      if (c.state === 'tele') return false;
      if (d.temper !== 'timid') c.fleeDone = true;
      if (c.state !== 'flee') { c.fleeT0 = this.t; c.fleeUntil = this.t + 5 + this.rng() * 3; }
      c.state = 'flee'; c.threat = from.nid; c.target = 0; c.why = d.temper === 'timid' ? 'hurt and frightened' : 'badly wounded (' + Math.round(c.hp / c.max * 100) + '%)'; return false;
    }
    if (c.state !== 'tele' && c.state !== 'rec') { c.state = 'stalk'; c.target = from.nid; c.why = 'attacked'; this.callPack(c, from); }
    else if (!c.target) c.target = from.nid;
    return false;
  }
  rand() { return this.rng(); }

  /* ---------- MP-05-07: pets (server/src/world/pets.ts) ---------- */
  /* a tamed creature leaves the wild (TASKS.tame): its spawner gets the vacancy, its pack lets it go, whoever fought it gives up;
     it stays in the world as a pet. Taken out of everyone's view and put back, so every client meets it again as a pet. */
  adopt(c: Creature, pet: PetState) {
    if (!this.creatures.has(c) || c.pet) return false;
    c.sp.n--; this.campLeft(c.sp, false); c.sp = petSpawner(c.type); c.sp.n = 1;
    for (const o of this.creatures) { if (o.leader === c) o.leader = null; if (o.target === c.nid && !o.pet) { o.state = 'return'; o.target = 0; } }
    c.leader = null; c.pet = pet; c.held = 0; c.state = 'idle'; c.act = 'following'; c.target = 0; c.threat = 0; c.why = ''; c.home = { x: c.s.x, y: c.s.y }; c.fleeDone = false;
    this.host.unplace(c); this.host.place(c); return true;
  }
  /* a pet put back into the world (its owner came in): its saved id when free, else a new one; null when it cannot stand there */
  petAt(type: string, x: number, y: number, hp: number, pet: PetState, id?: string): Creature | null {
    if (!this.data.species[type] || !this.petStand(x, y)) return null;
    const keep = !!id && this.host.claimId(this.realmId, id);
    const c = this.born(petSpawner(type), x, y, 0, x, y, null, keep ? id : this.host.actorId(this.realmId, 'mon:' + type));
    c.hp = Math.max(1, Math.min(c.max, hp)); c.pet = pet; c.act = 'following'; return c;
  }
  /* MP-05-06b: a summon called into the world (conjure.ts): its own species (the spell's numbers), its caster as owner */
  conjure(type: string, d: Species, x: number, y: number, pet: PetState, summon: SummonState): Creature | null {
    if (!this.petStand(x, y)) return null;
    const sp: Spawner = { key: 'conj:' + type, type, x: 0, y: 0, r: 0, max: 0, n: 0, next: 0 };
    const c = this.born(sp, x, y, 0, x, y, null, this.host.actorId(this.realmId, 'conj:' + type.replace(/^conj:/, '')), d);
    c.pet = pet; c.summon = summon; c.act = summon.wild ? 'waiting' : 'following'; return c;
  }
  /* MP-05-07b: a pet at no loyalty goes wild where it stands (petLoyaltyTick): a creature again, home here, on its own pet
     spawner (never refilled, unknown to a restart: it is gone after one). One that cannot stand on wild ground (a town) runs off. */
  unadopt(c: Creature): boolean {
    if (!this.creatures.has(c) || !c.pet) return false;
    c.pet = undefined; c.held = 0; c.lured = undefined; c.state = 'return'; c.act = 'idle'; c.target = 0; c.threat = 0; c.why = ''; c.home = { x: c.s.x, y: c.s.y };
    if (!this.stand(c.s.x, c.s.y)) { this.banish(c); return false; }
    this.host.unplace(c); this.host.place(c); return true;
  }
  /* herdUse: sent to a spot (game.js m.lured = { until: GT + HERD.walk }); it forgets whom it was after */
  herd(c: Creature, x: number, y: number, walk: number) {
    c.lured = { x, y, t0: this.t, until: this.t + walk }; c.target = 0; c.threat = 0; c.state = 'idle'; c.why = 'herded';
  }
  /* aiMon's lure: hurt since it was sent or out of time, it is itself again; else it walks there (at 0.7 of its pace) and lingers
     up to 5 s once arrived. true while it is herded. */
  private lureAct(c: Creature): boolean {
    const l = c.lured!; if (this.t > l.until || c.lastHurt > l.t0 || c.dead) { c.lured = undefined; return false; }
    c.target = 0; c.state = 'idle';
    const dl = Math.hypot(l.x - c.s.x, l.y - c.s.y);
    if (dl > 1.6) { this.stepTo(c, l.x, l.y, c.d.speed * .7); c.act = 'herded'; }
    else { if (!l.arrived) { l.arrived = true; l.until = Math.min(l.until, this.t + 5); } c.act = 'idle'; }
    return true;
  }
  /* petTick: follow a step behind the owner (catching up at once from far away), stay, or go for the creature named and strike it
     at the species' pace. Root and slow hold it as any creature (stepTo). Heals slowly once it has not been hurt for a while. */
  private petAct(c: Creature) {
    if (c.summon) return this.summonAct(c);
    const pt = c.pet!, d = c.d, o = this.host.petOwner ? this.host.petOwner(c) : null;
    let t = pt.order === 'attack' ? this.byNid.get(pt.tgt) : undefined;
    if (t && (t.dead || t.pet)) t = undefined;
    if (pt.order === 'attack' && !t) { pt.order = 'follow'; pt.tgt = 0; }
    const goal = t ? t.s : pt.order === 'stay' || !o ? null : { x: o.s.x + PET.follow.dx, y: o.s.y + PET.follow.dy };
    if (goal) {
      const dd = Math.hypot(goal.x - c.s.x, goal.y - c.s.y), held = !!(c.rootUntil && c.rootUntil > this.t);
      if (!t && o && Math.hypot(o.s.x - c.s.x, o.s.y - c.s.y) > PET.follow.catchUp && !held) {   // stairs, a recall: it is beside you again
        const at = this.petStand(goal.x, goal.y) ? goal : o.s; c.s.x = at.x; c.s.y = at.y; c.act = 'following';
      } else if (dd > (t ? (d.reach || 1.2) * .9 : PET.follow.near)) { this.stepTo(c, goal.x, goal.y, d.speed); c.act = t ? 'attacking' : 'following'; }
      else { if (t) this.face(c, t.s.x, t.s.y); c.act = t ? 'attacking' : 'following'; }
    } else c.act = pt.order === 'stay' ? 'staying' : 'waiting';
    c.state = t ? 'stalk' : 'idle'; c.target = 0;
    if (t && this.t >= pt.ready && Math.hypot(t.s.x - c.s.x, t.s.y - c.s.y) <= (d.reach || 1.2) + .2 && this.los(c.s.x, c.s.y, t.s.x, t.s.y)) {
      pt.ready = this.t + (d.rec || 1.2) + .4; this.stats.strikes++; if (this.host.petStrikes) this.host.petStrikes(c, t);
    }
    if (c.hp < c.max && this.t - c.lastHurt > PET.calm && !c.poison) c.hp = Math.min(c.max, c.hp + PET.regen * STEP);
  }
  /* summonTick: a wild summon hunts what it picked (looking again every 2 s) and never follows; a controlled one does as its owner
     says, like a pet. It walks into its reach, or stops where its bolt reaches and it can see; then a blow at its melee pace or a
     bolt at its bolt's pace. A summon never heals. */
  private summonAct(c: Creature) {
    const pt = c.pet!, sm = c.summon!, o = this.host.petOwner ? this.host.petOwner(c) : null, look = this.host.conjuredVictim;
    let tn = 0, tp: { x: number; y: number } | null = null;
    if (sm.wild) {
      if (this.t >= sm.retarget || !sm.tgt || !look || !look(c, sm.tgt)) { sm.tgt = this.host.conjuredPick ? this.host.conjuredPick(c) : 0; sm.retarget = this.t + CONJURE.retarget; }
      if (sm.tgt && look) { tp = look(c, sm.tgt); if (tp) tn = sm.tgt; else sm.tgt = 0; }
    } else if (pt.order === 'attack') {
      const t = this.byNid.get(pt.tgt);
      if (t && !t.dead && !t.pet) { tn = t.nid; tp = t.s; } else { pt.order = 'follow'; pt.tgt = 0; }
    }
    const reach = c.d.reach || CONJURE.reach, rng = sm.ranged ? sm.ranged[3] : 0, dd = tp ? Math.hypot(tp.x - c.s.x, tp.y - c.s.y) : 0;
    const sees = !!tp && this.los(c.s.x, c.s.y, tp.x, tp.y);
    const goal = tp ? (dd <= reach || (rng && dd <= rng && sees) ? null : tp) : sm.wild || pt.order === 'stay' || !o ? null : { x: o.s.x + PET.follow.dx, y: o.s.y + PET.follow.dy };
    if (goal) {
      const gd = Math.hypot(goal.x - c.s.x, goal.y - c.s.y), held = !!(c.rootUntil && c.rootUntil > this.t);
      if (!tp && o && Math.hypot(o.s.x - c.s.x, o.s.y - c.s.y) > PET.follow.catchUp && !held) { const at = this.petStand(goal.x, goal.y) ? goal : o.s; c.s.x = at.x; c.s.y = at.y; }
      else if (gd > (tp ? reach * .9 : PET.follow.near)) this.stepTo(c, goal.x, goal.y, c.d.speed);
    } else if (tp) this.face(c, tp.x, tp.y);
    c.act = tp ? 'attacking' : sm.wild ? 'waiting' : pt.order === 'stay' ? 'staying' : 'following';
    c.state = tp ? 'stalk' : 'idle'; c.target = 0;
    if (!tp || this.t < pt.ready || !sees) return;
    if (dd <= reach + .2) { pt.ready = this.t + (c.d.rec || 1.8); this.stats.strikes++; if (this.host.conjuredStrikes) this.host.conjuredStrikes(c, tn, 'melee'); }
    else if (sm.ranged && dd <= rng) { pt.ready = this.t + sm.ranged[2]; this.stats.strikes++; if (this.host.conjuredStrikes) this.host.conjuredStrikes(c, tn, 'ranged'); }
  }

  /* ---------- Server Living World step 1: the population through a restart, and creatures nobody is near ---------- */
  /* the population as the offline save's creature rows, each spawner's seconds to its next spawn, and the dice */
  pack(): PopulationSave {
    const packNo = new Map<Creature, number>(); let n = 0;
    for (const c of this.creatures) if (!c.pet && !c.practice && c.leader && this.creatures.has(c.leader) && !packNo.has(c.leader)) packNo.set(c.leader, ++n);
    const list = [...this.creatures].filter(c => !c.pet && !c.practice).map(c => ({ id: c.id, type: c.type, sp: c.sp.key, x: c.s.x, y: c.s.y, hp: c.hp, hx: c.home.x, hy: c.home.y,
      pack: packNo.get(c.leader && this.creatures.has(c.leader) ? c.leader : c) || 0, lead: packNo.has(c) }));
    const timers: Record<string, number> = {};
    for (const s of this.spawners) { const left = Math.ceil(s.next - this.t); if (left > 0) timers[s.key] = left; }
    const camps: Record<string, CampSave> = {};
    for (const [id, cp] of this.camps) {
      const o: CampSave = { ever: cp.ever, cleared: cp.cleared, clears: cp.clears };
      if (cp.cleared && cp.clearedAt !== null) o.rec = Math.ceil(cp.clearedAt + cp.recover - this.t);
      if (cp.nextAt > this.t) o.next = Math.ceil(cp.nextAt - this.t);
      camps[id] = o;
    }
    return { v: 1, world: this.data.world, rows: this.SIM.packCreatures(list), timers, rng: this.rng.state(), camps };
  }
  /* restore a saved population into this (empty) one. Rows are validated by SIM.unpackCreatures (unknown species or
     spawners, broken numbers, repeated ids, more than a spawner holds: dropped and counted, never duplicated); a creature
     whose spot is no longer standable (the map changed) goes home or is dropped. `away` is the seconds the world was not
     running: spawner timers run down by it and a spawner with room gets the respawns it was owed. Throws on a row of an
     unknown shape, leaving the caller to start fresh. */
  unpack(saved: PopulationSave, away: number): Restored {
    if (!saved || saved.v !== 1 || !Array.isArray(saved.rows) || typeof saved.timers !== 'object' || !saved.timers) throw new Error('population row: unknown shape');
    if (this.creatures.size) throw new Error('population row: the population is not empty');
    const byKey = new Map(this.spawners.map(s => [s.key, s] as [string, Spawner])), species = this.data.species;
    const res = this.SIM.unpackCreatures(saved.rows, { validType: t => typeof t === 'string' && !!species[t],
      capOf: k => { const s = typeof k === 'string' ? byKey.get(k) : undefined; return s ? Math.max(s.max, s.nightMax || 0) : 0; }, maxHp: t => species[t].hp });
    const out: Restored = { restored: 0, dropped: res.dropped, why: res.why, owed: 0 };
    away = Number.isFinite(away) && away > 0 ? away : 0;
    /* MP-04-04a: each camp's record, its times moved on by the time away (a row from before camps were saved: fresh records) */
    const savedCamps = saved.camps && typeof saved.camps === 'object' ? saved.camps : {};
    for (const [id, cp] of this.camps) {
      const o = Object.prototype.hasOwnProperty.call(savedCamps, id) ? (savedCamps as Record<string, CampSave>)[id] : null;
      if (!o || typeof o !== 'object') { this.camps.set(id, this.newCamp(cp.def)); continue; }
      const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : 0, cleared = o.cleared === true;
      const fresh = this.newCamp(cp.def, { ever: o.ever === true, cleared, clearedAt: cleared ? this.t + Math.min(cp.recover, num(o.rec)) - away - cp.recover : null,
        nextAt: this.t + Math.min(Math.max(cp.recover, cp.trickle), num(o.next)) - away, clears: Number.isSafeInteger(o.clears) && o.clears >= 0 ? o.clears : 0 });
      this.camps.set(id, fresh);
    }
    for (const s of this.spawners) if (s.camp) s.cp = this.camps.get(s.camp);
    const drop = (k: string) => { out.dropped++; out.why[k] = (out.why[k] || 0) + 1; };
    const leaders = new Map<number, Creature>(), followers: [Creature, number][] = [];
    for (const r of res.list) {
      const s = byKey.get(r.sp)!; if (s.type !== r.type) { drop('species changed'); continue; }
      let x = r.x, y = r.y; if (!this.stand(x, y)) { const near = this.nudge(x, y); if (near) [x, y] = near; } if (!this.stand(x, y)) { if (this.stand(r.hx, r.hy)) { x = r.hx; y = r.hy; } else { drop('footing'); continue; } }
      if (!this.host.claimId(this.realmId, r.id)) { drop('id taken'); continue; }
      let h = 0; for (let i = 0; i < r.id.length; i++) h = (h * 31 + r.id.charCodeAt(i)) >>> 0;
      const c = this.born(s, x, y, h % 8, r.hx, r.hy, null, r.id);
      c.hp = Math.min(c.max, r.hp); if (c.hp < c.max) c.state = 'return';   // a hurt creature walks home and heals there, as after any fight
      if (s.cp) { s.cp.alive++; s.cp.ever = true; }   // counted back in, not a replenishment (ecology.js ecoRestore)
      if (r.pack) { if (r.lead) leaders.set(r.pack, c); else followers.push([c, r.pack]); }
      out.restored++;
    }
    for (const [c, p] of followers) c.leader = leaders.get(p) || null;
    if (Number.isFinite(saved.rng)) this.rng.setState(saved.rng);
    const night = isNight(this.clock.period());
    /* MP-04-04a: a camp gets back only the members it would have while away: none before its recovery time is out, then one per
       trickle (ecology.js spawnTick with SIM.newCamp canSpawn), shared by its spawners; a camp that was never cleared, any */
    const budget = new Map<Camp, number>();
    for (const cp of new Set(this.camps.values())) {
      if (!cp.cleared || cp.clearedAt === null) { budget.set(cp, Infinity); continue; }
      const from = Math.max(cp.clearedAt + cp.recover, cp.nextAt);
      budget.set(cp, from > this.t ? 0 : 1 + Math.floor((this.t - from) / cp.trickle));
    }
    for (const s of this.spawners) {
      const left0 = Math.max(0, Number(saved.timers[s.key]) || 0), cap = this.capOf(s, night);
      s.next = this.t + Math.max(0, left0 - away);
      if (s.n >= cap || left0 > away) continue;
      const resp = s.delay || (species[s.type].resp || 90);
      let turns = Math.min(OWED_MAX, 1 + Math.floor((away - left0) / resp));
      while (turns-- > 0 && s.n < cap) {
        if (s.cp && !(budget.get(s.cp)! > 0)) break;
        const n = this.spawnInto(s, true, cap); if (!n) break; out.owed += n;
        if (s.cp) budget.set(s.cp, budget.get(s.cp)! - n);
      }
      s.next = this.t + this.respOf(s);
    }
    return out;
  }
  /* creatures nobody is near do not step (tiers), so one left chasing, fleeing or hurt when the last character went away
     would stay like that until someone came back. After SETTLE_AFTER seconds of that it is simply home, healed and idle,
     as it would have been had it walked. Never in sight: neither it nor its home is within the live radius of anyone. */
  settle(dt: number, after = SETTLE_AFTER): number {
    let n = 0;
    for (const c of this.creatures) {
      if (c.liveTick === this.ticks || c.pet) continue;   // stepped this tick: someone is near (a pet waits where it was left)
      if (c.state === 'idle' && c.hp >= c.max) { c.lone = 0; continue; }
      c.lone += dt; if (c.lone < after) continue;
      let seen = false; this.host.playersNear(this.realmId, c.home.x, c.home.y, ACTIVE_RADIUS, () => { seen = true; }); if (seen) continue;
      if (this.stand(c.home.x, c.home.y)) { c.s.x = c.home.x; c.s.y = c.home.y; this.host.place(c); }
      c.state = 'idle'; c.act = 'idle'; c.target = 0; c.threat = 0; c.why = ''; c.hp = c.max; c.ward = c.d.ward || 0; c.mode = 'melee'; c.fleeDone = false; c.wStuck = 0; c.speed = 0; c.changed = false; c.lone = 0; c.poison = undefined; c.mg = undefined; c.lured = undefined;
      n++; this.stats.settled++;
    }
    return n;
  }
  count() { let stalking = 0, fleeing = 0; for (const c of this.creatures) { if (c.state === 'stalk') stalking++; else if (c.state === 'flee') fleeing++; } this.stats.stalking = stalking; this.stats.fleeing = fleeing; return this.creatures.size; }
}
