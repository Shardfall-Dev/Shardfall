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
import { BUSY, HuntingGrounds, type HuntSpawner } from './respawn';   // PL-07-01: creatures come back sooner where many hunt (off by default)
import fs = require('node:fs');
import path = require('node:path');
import zlib = require('node:zlib');
import crypto = require('node:crypto');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import type { SimApi, SimClock, SimFactions, SimRng, SimCamp } from '../../../shared/game-rules-adapter';
import type { Terrain } from './terrain';
import { groundOf, smooth, crowdDir, type NearFn } from './townsfolk';
import { newSearch } from './gridsearch';   // SIM.newSearch node for node, cheaper
import { PET, type PetState, type Grow } from './pets';
import PO = require('../../../shared/petorders');
import WB = require('../../../shared/warband');
import DR = require('../../../shared/dragons');   // dragons: breeds, lairs, breath, flight
import RH = require('../../../shared/rarehues');   // owner 12-19: rare coats   // controls C14: guard and halt
import { bindBreak } from './magic';
import { CONJURE, type SummonState } from './conjure';

export interface Species {
  n: string; size: number; hp: number; speed: number; aggro: number; leash: number; reach?: number;
  cls?: string;   // MP-05-02b: 'animal' for the game's animals (game.js SPECIES_CLASS, isAnimal: the skinning knife's beast bonus)
  atk?: number; def?: number; dmg?: number[]; tele?: number; rec?: number; armor?: number; ar?: number; str?: number; dex?: number; diff?: number;
  ward?: number; ranged?: number; keep?: number; aoe?: number;
  /* MP-05-09, the dungeon bosses (game.js aiMon / monStrike): a broken ward re-forms wardEvery seconds later; a second, ranged
     attack (a bolt) at whoever stands out of reach but within range; loot: rare drops by chance (game.js killMon) */
  wardEvery?: number; ranged2?: { dmg: number[]; range: number; tele: number; magic?: number };
  /* shared/dragons.js: a cone of breath (dmg: the roll at full health), what a tame one fights with instead (SK.tamedOf), and
     whether a wild one circles over its lair while nobody is about */
  breath?: DR.Breath; tamed?: Partial<Species>; flies?: boolean;
  /* MP-05-06: magic numbers (game.js MON): the circle of a creature's own ranged spell (the ash wisp's fire), its Resisting
     Spells (else diff − 15) and its mind for a Mindburst (else 20 + 0.6 diff) */
  magic?: number; resist?: number; int?: number;
  /* MP-04-04c (game.js MON hideChance / hide): the chance it lies hidden when it comes into the world or gets home, and what
     Detecting Hidden must beat to find it (else 0.8 of its difficulty) */
  hideChance?: number; hide?: number;
  /* MP-05-03b: venom (game.js MON poison: [tier, chance]), rolled on a blow of its own that wounds a character */
  poison?: [number, number];
  /* game.js MON bleed: [total, chance, seconds], a blow that wounds may open a bleeding wound (Wyrmhold's Tithe flayers) */
  bleed?: [number, number, number?];
  loot?: Record<string, number[]>; purse?: number[]; rare?: [string, number][];
  skin?: Record<string, [number, number]>;   // MP-05-04b: what carving its remains gives (game.js MON skin), camping.ts
  f?: string; hours?: string; temper?: string; hear?: number; terr?: number; pur?: number; flight?: number; social?: string; grp?: number[];
  resp?: number; cour?: number; nv?: number; night?: boolean; flee?: number; boss?: boolean;
  /* MP-04-04b (src/ecology.js ECO): aggression, what it hunts (species or factions), seconds a meal lasts, how far it calls its
     kind, and the trips its camp sends (orc patrols, the dead's night walk, bandits by the road) */
  agg?: number; prey?: string[]; sated?: number; call?: number; sortie?: { kind: string; every: number[]; size: number; wait?: number; night?: boolean };
  /* SBX-8 (server/src/world/gmevents.ts): a Game Master's event creature carries its own copy of the species: the event it belongs to,
     the GM account that raised it, and whether its body holds the species' loot (gm_event rows in the journal) or nothing */
  gmEv?: string; gmBy?: string; gmLoot?: boolean;
}
export interface SpawnerDef { key: string; type: string; x: number; y: number; r: number; max: number; nightMax?: number; pack?: number; region?: string; camp?: string; boss?: boolean; delay?: number; back?: [number, number]; herd?: boolean }   // herd: a tamers' herd (src/wilds.js HERDS); back: seconds until the next one, between these (a dragon's lair)
/* MP-04-04a: a camp (src/ecology.js ecoGenerate): members when full, seconds a cleared camp stays silent, seconds between returns after */
export interface CampDef { id: string; name: string; x: number; y: number; cap: number; recover: number; trickle: number; kind?: string; trips?: Record<string, TripDef>; raids?: boolean }
/* MP-04-04b: a kind of trip a camp makes (src/online.js onCampTrips): the road routes the game would pick ([x, y] waypoints, one per
   direction down the road), the old short sortie down the trail when no road is near, and how long each waits at its far end */
export interface TripDef { routes: [number, number][][]; short: [number, number] | null; wait: number; shortWait: number }
/* a trip under way (src/patrols.js patPlan / patSortieStep): its leader walks the waypoints out, waits, walks them back and goes
   home; the rest follow it. Not saved, as offline (a reload calls a patrol off). */
export interface Trip { camp: string; kind: string; leader: Creature; was: Map<Creature, Creature | null>; pts: { x: number; y: number }[]; back: { x: number; y: number }[];
  i: number; phase: 'out' | 'wait' | 'back' | 'home'; until: number; legAt: number; wait: number; ground: { x: number; y: number } | null; walk: number }
export interface PopulationData { build: string; world: string; species: Record<string, Species>; spawners: SpawnerDef[]; camps: CampDef[]; sightBlock: Uint8Array; ground: Uint8Array; W: number; H: number }

/* 2026-12-23 (tick cost at 200 players): every species carries every field some species has, undefined where it has none, in one order:
   one object shape instead of about forty-five, and the creatures' step reads their numbers the quick way. undefined reads as a
   missing field did, and is left out of JSON. */
function oneShape(species: Record<string, Species>): Record<string, Species> {
  const keys = new Set<string>(); for (const k in species) for (const f in species[k]) keys.add(f);
  const out: Record<string, Species> = {};
  for (const k in species) { const d: any = {}, s = species[k] as any; for (const f of keys) d[f] = s[f]; out[k] = d; }
  return out;
}
/* dragons (DRAGONS=on): whether the wild dragons' lairs are filled. Their species are always there, so a tame one outlives the switch */
export function loadPopulation(repoRoot: string, terrain: Terrain, dragons = false): PopulationData {
  const dir = path.join(repoRoot, 'server', 'data');
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'population.json'), 'utf8'));
  const ground = zlib.gunzipSync(fs.readFileSync(path.join(dir, 'ground.bin.gz')));
  if (crypto.createHash('sha256').update(ground).digest('hex') !== m.groundSha256) throw new Error('server/data/ground.bin.gz does not match population.json — run python3 tools/export-world.py');
  if (m.world !== terrain.hash) throw new Error(`population.json was exported for world ${m.world}, the terrain is ${terrain.hash} — run python3 tools/export-world.py`);
  if (ground.length !== terrain.world.W * terrain.world.H) throw new Error('ground mask size differs from the world');
  for (const t of DR.types()) m.species[t] = Object.assign({}, DR.BREEDS[t].mon, DR.BREEDS[t].eco, DR.BREEDS[t].flies ? { flies: true } : {});
  m.spawners = m.spawners.concat(WB.types().map((t: string) => ({ key: 'wb:' + t, type: t, x: 0, y: 0, r: 1, max: 0 })));
  if (dragons) m.spawners = m.spawners.filter((s: SpawnerDef) => !s.key.startsWith('drg:')).concat(DR.spawners());   // last, after every older creature's
  for (const id in WB.CHIEFS) { const B = WB.CHIEFS[id]; m.species[id] = Object.assign({}, m.species[B.base], B.mon, { rare: undefined, sortie: undefined, resp: 0 }); }   // the warband's chiefs (warband.ts): its spawners never fill by themselves
  for (const s of m.spawners) if (!m.species[s.type]) throw new Error('spawner ' + s.key + ': unknown species ' + s.type);
  const camps: CampDef[] = Array.isArray(m.camps) ? m.camps : [], campIds = new Set(camps.map(c => c.id));
  for (const s of m.spawners) if (s.camp && !campIds.has(s.camp)) throw new Error('spawner ' + s.key + ': unknown camp ' + s.camp + ' — run python3 tools/export-world.py');
  const sightBlock = new Uint8Array(64); for (const t of m.sightBlock) sightBlock[t] = 1;
  return { build: m.build, world: m.world, species: oneShape(m.species), spawners: m.spawners, camps, sightBlock, ground: new Uint8Array(ground), W: terrain.world.W, H: terrain.world.H };
}

/* what the creature system needs from the world loop */
export interface PlayerView { nid: number; s: { x: number; y: number }; speed: number; ghost: boolean; hidden?: boolean; characterId?: string }   // hidden (MP-05-08a): unseen, as a ghost is unhunted
export interface CreatureHost {
  nextNid(): number;
  /* owner 12-19 (shared/rarehues.js): a respawn's rare coat, drawn from the population's own 'hues' stream; null: an ordinary coat */
  rareHue?(type: string, d: Species, rng: () => number): string | null;
  /* owner 12-19 (src/skills.js SK.PET_QUALITY): a tameable animal's quality grade, from the population's own 'quality' stream; null: none */
  quality?(type: string, d: Species, rng: () => number): number | null;
  /* is q a grade this kind may have (a saved one read back) */
  qualityOk?(type: string, q: number): boolean;
  /* a pet's most health: its grade's, plus what it has learned */
  petMaxHp?(type: string, q: number | undefined, gr: Grow | undefined): number;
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
  /* the Greenhand standing (shared/greenhand.js): is this character one, and tell it a creature held back */
  greenhand?(p: PlayerView): boolean;
  greenhandNote?(c: Creature, p: PlayerView): void;
  /* just restored to life at a shrine (shared/greenhand.js SPARE_S): left alone; and its end, when they or their pet hurt a creature */
  spared?(p: PlayerView): boolean;
  spareOver?(nid: number): void;
  creaturesNear(realmId: string, x: number, y: number, r: number, fn: (c: Creature) => void): void;
  bodiesNear?: NearFn;   // 2026-12-14: anyone near a point (crowd steering, townsfolk.ts crowdDir); without it creatures walk through each other, as before
  activeCreatures(realmId: string, r: number, fn: (c: Creature) => void): void;
  /* combat: a creature's blow lands on a character (resolved by the world with the shared rules); events go to those in view.
     dmg: another damage range than the species' own (a boss's bolt, MP-05-09); magic: the bolt is a spell of that circle (MP-05-06) */
  creatureStrikes(c: Creature, playerNid: number, dmg?: number[], magic?: number): void;
  event(realmId: string, x: number, y: number, payload: object): void;
  /* MP-05-07: a pet's owner (null: not in the world, or a ghost), and a pet's blow at a creature (resolved by the world) */
  petOwner?(c: Creature): PlayerView | null;
  petStrikes?(c: Creature, t: Creature): void;
  /* the PvP law, part 3c (docs/design/PVP_LAW.md): where a character or someone else's pet that a pet or a controlled summon was set on
     stands (null: no longer a lawful, living, seen foe), a pet's blow at it (resolved by the world: the owner answers for it), and any
     harm that reaches a pet (Population.hurt hands it over: the law, the pet's own death; never remains, so always false) */
  petFoe?(c: Creature, nid: number): { x: number; y: number } | null;
  /* controls C14, guard: the characters who harmed a pet's owner lately (shared/petorders.js GUARD.memory) and may lawfully be fought back */
  petGuardFoes?(c: Creature, owner: PlayerView): { id: number; x: number; y: number }[];
  petStrikesFoe?(c: Creature, nid: number): void;
  petBreathes?(c: Creature, nid: number): void;   // a tame dragon's breath, at the one it was set on and nobody else
  petHurt?(c: Creature, dmg: number, from: PlayerView): boolean;
  unbound?(c: Creature): void;   // QA III #506: a wound broke its bind (told to everyone in view as combat { k: 'unbind' })
  /* MP-05-06b, the summons (conjure.ts): a wild summon's next victim (a creature's or its caster's nid, 0: none), whether that victim
     still counts, and a summon's blow ('melee') or bolt ('ranged') at a creature or at its caster (resolved by the world) */
  conjuredPick?(c: Creature): number;
  conjuredVictim?(c: Creature, nid: number): { x: number; y: number } | null;
  conjuredStrikes?(c: Creature, nid: number, how: 'melee' | 'ranged'): void;
  /* MP-04-04b: a wild creature's blow at another (resolved by the world: the species against the species, remains if it kills);
     a creature that fell in a fight settled at a distance (its remains); the blow rules a settled fight uses */
  creatureBites?(c: Creature, t: Creature): void;
  creatureSlain?(c: Creature, by: Creature | null): void;
  blowRules?(): { hit(atk: number, def: number): number; mit(v: number, D: Species, rng: () => number): number };
  /* MP-04-01c (src/ambush.js, src/npcfight.js): the travelling merchant and his caravan guard as quarry (alive, in the world: where
     they stand), and a creature's blow at one of them (resolved by the world); a raider of Brigand's Rest at rest is walked by the
     raid (true: its step is spoken for) and is told when it leaves the world (what it carries falls with it) */
  folkView?(realmId: string, nid: number): PlayerView | null;
  creatureHitsFolk?(c: Creature, nid: number): void;
  raidIdle?(c: Creature): boolean;
  creatureFell?(c: Creature, from: PlayerView | null, t: number): void;   // a creature died of a blow (deeds.ts)
  raidStruck?(c: Creature, dmg: number, from: PlayerView): void;   // a blow on one of a warband (warband.ts)
  creatureGone?(c: Creature, died: boolean): void;
}

export type CreatureState = 'idle' | 'stalk' | 'tele' | 'rec' | 'flee' | 'return';
/* the ordinary coat a pet keeps for life (shared/rarehues.js coatOf): the one it wore when it was tamed or first seen, by the id the
   game draws it with (src/online.js: a million and its number) */
export const coatOfNid = (nid: number) => RH.coatOf(1e6 + nid);
const keepCoat = (c: { nid: number }, pet: PetState) => { if (!RH.coatOk(pet.coat)) pet.coat = coatOfNid(c.nid); };
export interface Creature {
  /* the Greenhand standing: when each character (by nid) or its pet last struck this one (the population clock): within a minute it
     may go for a Greenhand, in self-defence */
  ghStruck?: Map<number, number>; ghTold?: Set<number>;
  /* SBX-15: Discordance on it (the population clock): its attack, defence, armour and blows fall by pct until then (world.ts dv) */
  discord?: { until: number; pct: number };
  kind: 'creature'; nid: number; id: string; realmId: string; type: string; sp: Spawner; d: Species;
  s: { x: number; y: number; sect: number }; home: { x: number; y: number };
  hp: number; max: number; speed: number; changed: boolean; cell: number; slot: number;
  jumped?: boolean;   // a pet put beside its owner since its last step (a deck, a gate): those who see it are told even if it then stands still
  state: CreatureState; act: string; target: number; threat: number; fleeUntil: number; fleeT0: number; preyTired: number; fleeSide?: number; fleeSideT?: number; fleeProg?: { t: number; x: number; y: number } | null; cornerUntil?: number;
  crowd?: MV.CrowdState;   // crowd steering (townsfolk.ts crowdDir), never saved
  retNav?: RetNav;   // 2026-12-17: walking home round a fence (never saved)
  petNav?: RetNav;   // 2026-12-17 (stage 5): a pet or summon walking to its owner or its quarry round a fence; stage 6: a trip's leader on its leg, a packmate fallen behind its leader (never saved)
  chaseNav?: { clear: boolean; clearAt: number; path: number[][] | null; wi: number; gx: number; gy: number; planAt: number; failT: number; seenAt: number; sp: { t: number; x: number; y: number } | null; stalls?: number };   // game.js monChaseStep (never saved)
  side?: MV.SideRec;   // its sidestep's record (shared/movement.js sideNote; never saved)
  wx: number; wy: number; wt: number; wStuck: number; thinkAt: number; leader: Creature | null; seenAt: number; why: string;
  near?: number;   // at a random camp: how far round its fire it roams (rehome; put back with the camp, never saved)
  led?: true;   // GA2 tick spikes: it has been some creature's leader (or a trip's), so its removal must clear the references to it
  st: number; lastHurt: number; ward: number; fleeDone: boolean; dead: boolean;
  /* MP-05-09 (game.js aiMon): the attack being wound up (a blow, a boss's area slam, a boss's bolt), where a bolt is aimed, when a
     broken ward re-forms and when the next bolt may come */
  mode: 'melee' | 'aoe' | 'r2' | 'breath'; aim: { x: number; y: number }; wardAt: number; r2At: number;
  liveTick: number; lone: number;   // the last tick it was stepped (near a character), and how long it has been unsettled with nobody near
  /* MP-05-02 (weapon procs, SF.PROC): timed statuses and bleeds a character's weapon left on it (wfx), its crowd-control
     diminishing returns (ccr), until when a Paralyzing Blow holds it and a Hamstring slows it (on this population's clock), and
     the cooldowns of the weapon it fights with (SF.MON_WPN). Not saved: all of it lasts seconds. */
  wfx?: any; ccr?: any; rootUntil?: number; pinUntil?: number; slowUntil?: number; pcd?: any;
  movedAt?: number;   // MP-05-02b: when it last moved (population clock): the scimitar's moving cut (game.js t.movedAt)
  /* MP-05-06b: Inflict Poison (SF.poisonOnto on the population's clock; src: the caster's nid). Not saved: it lasts seconds. */
  poison?: { tier: number; ticks: number; next: number; src: number };
  /* MP-05-06b: boons, hexes and Ward of Protection on it (server/src/world/magic.ts Statuses, population clock). Not saved. */
  mg?: { mods?: any; armor?: { v: number; until: number } | null; bindEnd?: number };
  /* MP-05-07 (server/src/world/pets.ts): a tamed creature's master and orders (a pet never thinks like the wild: petAct), and until
     when a creature being tamed holds still (game.js m.taming). Pets are saved with their owner, never with the population. */
  pet?: PetState; held?: number;
  spurned?: number;   // until when a failed taming attempt keeps it too angry to try again (World.tameStep)
  /* owner 12-19 (shared/rarehues.js): a rare coat, rolled at a respawn or given by a Game Master; saved with the population and on the pet row */
  hue?: string;
  /* owner 12-19 (SK.PET_QUALITY): a tameable animal's quality grade 0-7, born with it; saved with the population and on the pet row */
  q?: number;
  /* MP-05-06b (server/src/world/conjure.ts): a summon is a pet that carries its spell's numbers; never saved */
  summon?: SummonState;
  /* MP-05-07b: Herding (game.js m.lured): walking to a spot on the population's clock, until it is hurt or the time is up. Not saved. */
  lured?: { x: number; y: number; t0: number; until: number; arrived?: boolean };
  /* MP-05-10 (server/src/world/quests.ts, game.js tutSpawn): a practice creature of an optional quest's drill, raised for one
     character on that step: its own name, softer blows (soft: the damage range), town ground under its feet, an empty body,
     and never saved. Only its owner's own weapon earns the step. */
  practice?: { owner: string; key: string; soft: [number, number]; name: string; bold?: number };   // bold: goes for its owner by itself, from this moment at the latest (world.ts drillStep)
  passing?: boolean;   // Living World part 2 (roadlife.ts): an encounter's beast or brigand, never saved
  gm?: string;         // SBX-8 (gmevents.ts): the Game Master event it belongs to; never saved
  /* MP-04-04b (src/ecology.js, src/patrols.js): the camp trip it is on; where it fights from out on a trip (its pursuit is counted
     from there, not from home); when it last ate (a predator hunts again once its meal is spent) and until when it feeds at a kill;
     when a fight it was in was last settled at a distance. Not saved. */
  trip?: Trip; anchor?: { x: number; y: number } | null; fedAt: number; wildThinks: number; inView: number; feed?: { x: number; y: number; until: number }; settledAt?: number;
  /* MP-04-04c (game.js m.hidden): lying hidden. Nobody is shown it, no character can target it; it springs an ambush on a character
     who comes within AMBUSH_RANGE, and a blow, Detecting Hidden or Unveil brings it out. Saved with the population (the game's flag).
     shout: a word it calls as it comes out ('Ambush!'), shown with it to those who meet it until then (population clock). */
  hidden: boolean; shout?: { text: string; until: number };
  /* MP-05-08c (server/src/world/bard.ts, game.js m.pacified / m.provoked): until when Peacemaking keeps it calm (it goes for nobody
     and picks no fight; any harm ends it), and until when Provocation keeps it on the creature it was set against (population clock).
     Not saved: they last seconds. */
  pacified?: number; provoked?: number;
  /* MP-05-08b (game.js npcPack, m.pack2): its pack once someone snooped or robbed it (rolled from its loot table and purse); its body
     then holds what is left. Saved with it (the creature row's bag). */
  bag?: { items: any[]; ver: number };
  /* MP-04-01c (src/ambush.js m.raid): the raid on the merchant it is part of (server/src/world/raids.ts). Not saved here: the raid's
     own row (living system 'raids') keeps the party and what it carries. */
  raid: unknown;
  /* shared/dragons.js, not saved: circling over its lair (nothing can touch it, and it touches nothing), when it last had company on
     the ground, and when it was last in a fight (its breath never comes in the first seconds of one) */
  aloft?: boolean; calmAt: number; fightAt: number;
  /* UOR-1d: until when (the population clock) it is after an escorted traveller rather than the nearest character (lureFolk) */
  lure?: number;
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
const CHASE = { recheck: .25, replan: 1, moved: 2, pad: 24, nodes: 12000, giveUp: 4, perTick: 8 };   // a chase round a fence or a wall (chaseTo; game.js MON_CHASE)
/* 2026-12-17 (AI-01/AI-02, game.js aiMon 'return'): walking home is judged by ground gained toward home over a window, never by
   one step's movement (a sidestep along a fence moves it and gains nothing). A window with less than `gain` m gained routes it round
   on a tile path (legs of at most `leg` m, the chase's search box and budget); a plan that finds no way is tried again after `retry` s;
   after `putBack` windows without ground and out of everyone's sight it is put back home (game.js retStuck >= 8). Its home never moves
   because it is stuck, and a creature held where it stands (a bind, a Paralyzing Blow, a tamer) is not stuck. */
export const RETURN = { window: 1.5, gain: .3, leg: 50, retry: 6, putBack: 8, perTick: 2, nodes: 600, ms: .5, slice: 48 };   // perTick: walks home set out on a search a tick; a realm's searches home share `nodes` nodes and `ms` a tick, sliced (never one 12,000-node search in a tick)
/* 2026-12-17 (AI audit stage 5): a pet's or summon's walk to a goal that moves (followTo): judged every `window` s, planned again once the goal
   has moved `moved` m or after `replan` s on a path; searches and budget are RETURN's (the walks-home budget, not raised) */
const FOLLOW = { window: 1, moved: 2, replan: 3 };
interface RetNav { path: number[][] | null; wi: number; planAt: number; route: boolean; prog: { t: number; d: number } | null; stuck: number; gx: number; gy: number; search?: any; tx?: number; ty?: number; rest?: number[] }
export const IDLE_EVERY = 2;              // 2026-12-18: an idle creature in sight steps every IDLE_EVERY ticks (Population.idleLazy); the client draws 120 ms behind, so never more than 2
const THINK_TICKS = 9;                    // ~0.45 s between looks (ecoThink)
const SPAWN_EVERY = 20;                   // spawners are checked once a second
const PLAYER_FACTION = 'adventurers';
export const SETTLE_AFTER = 30;           // seconds unsettled with nobody near before a creature is simply home, healed and idle
const OWED_MAX = 8;                       // respawn turns a spawner can be owed for time the server was down
export const BOLT_SPEED = 14;             // tiles a second: a boss's bolt flies to where it was aimed (game.js monStrike, 'r2')
export const BOLT_EVERY = 5;              // seconds between a boss's bolts (game.js monStrike: m.r2At = GT + 5)
export const BOLT_DODGE = 1.1;            // a bolt hits only a target still within this of where it was aimed
/* MP-04-04b: a pack with no trip of its own goes hunting (ecology.js ecoCampTick); a trip's pace is .55 of the species' speed */
const HUNT_TRIP = { kind: 'hunt', every: [240, 420], size: 3 };
/* SEEN_RADIUS: tiles from a character within which creatures' business with each other is stepped blow by blow (what can be seen,
   P.VIEW_RADIUS 40, and a margin; src/tiers.js tier A); beyond it trips hop and fights are settled. Checked every SEEN_EVERY ticks. */
const SEEN_RADIUS = 46, SEEN_EVERY = 10;
const TRIP_PACE = .55, FAR_FROM_HOME = 25, PACK_REACH = 48;   // PACK_REACH: a pack's members answer their leader within this
/* MP-04-04c (game.js aiMon): a hidden creature springs on an enemy character within this, winding its blow up at once */
export const AMBUSH_RANGE = 2.4;
const SHOUT_FOR = 1.5;   // seconds an ambusher's shout is still shown to someone who only now meets it

/* the world clock: hour of day from wall-clock seconds since EPOCH, by SIM.newClock (a 120-minute day, 09:00 at the epoch) */
export const CLOCK_EPOCH_MS = Date.UTC(2026, 10, 28);
export interface Clock { hour(): number; period(): string; dark(): number; dayMinutes: number; day?(): number }   // day: the game day (SIM clock dayAt), MP-04-02c
export function worldClock(SIM: SimApi, now: () => number = Date.now): Clock {
  const c: SimClock = SIM.newClock({ dayMinutes: SIM.CLOCK.dayMinutes, offset: SIM.CLOCK.startHour });
  const t = () => (now() - CLOCK_EPOCH_MS) / 1000;
  return { hour: () => c.hourAt(t()), period: () => c.periodAt(t()), dark: () => SIM.lightAt(c.hourAt(t())).dark, dayMinutes: c.dayMinutes, day: () => c.dayAt(t()) };
}
/* a pet's own spawner: never filled, never counted, never saved (a pet is saved with its owner) */
const petSpawner = (type: string): Spawner => ({ key: 'pet:' + type, type, x: 0, y: 0, r: 0, max: 0, n: 0, next: 0 });
const isNight = (period: string) => period === 'night' || period === 'deepnight' || period === 'sunset';

export class Population {
  readonly creatures = new Set<Creature>();
  readonly byNid = new Map<number, Creature>();
  readonly spawners: Spawner[];
  readonly hunting: HuntingGrounds | null = null;   // PL-07-01 (respawn.ts): null while busy respawns are off
  /* bolts in flight (MP-05-09): they land even if nobody is near the boss any more, then hit or are dodged */
  readonly bolts: { c: Creature; nid: number; x: number; y: number; at: number }[] = [];
  private rng: SimRng;
  private factions: SimFactions;
  private t = 0;           // simulation seconds since this population started
  private ticks = 0;
  /* MP-04-04a: the camps (SIM.newCamp on this population's clock): a cleared camp stays silent for its recovery time, then its
     members come back one every trickle seconds until it is full (ecology.js spawnTick, ecoKilled, ecoLeft) */
  readonly camps = new Map<string, Camp>();
  stats = { spawned: 0, sunk: 0, active: 0, thinks: 0, stalking: 0, fleeing: 0, flanks: 0, fetching: 0, fetched: 0, rallied: 0, strikes: 0, killed: 0, settled: 0, blasts: 0, breaths: 0, bolts: 0, campsCleared: 0, campsRecovered: 0, campReturns: 0,
    /* MP-04-04b: trips sent by kind, trips home, trips whose leader fell, waypoints skipped; creature-against-creature fights begun
       (hunts: a predator after prey), fights settled at a distance and who died or fled in them */
    trips: 0, patrols: 0, haunts: 0, lurks: 0, scouts: 0, huntTrips: 0, tripsHome: 0, tripsFallen: 0, tripSkips: 0, hunts: 0, mvm: 0, fightsSettled: 0, fightDead: 0, fightFled: 0,
    /* MP-04-04c: creatures that went into hiding, came out of it, and ambushes sprung on characters */
    hid: 0, unhid: 0, ambushes: 0,
    /* 2026-12-17 (AI-01/AI-02): walking home: route plans made, plans that found no way, windows with no ground gained (held
       creatures not counted), and ones put back home out of everyone's sight after RETURN.putBack such windows (game.js stuckHomes) */
    retPlans: 0, retNoPath: 0, retStalls: 0, stuckHomes: 0, cornered: 0,
    /* 2026-12-17 (stage 5): a pet or summon walking round something in the way (followTo): plans, plans with no way, held windows */
    petPlans: 0, petNoPath: 0, petStalls: 0,
    /* owner 12-19: respawns that came in a rare coat (shared/rarehues.js) */
    rareHues: 0,
    /* PL-07-01: spawner turns that came sooner because many hunt there (respawn.ts; 0 while it is off) */
    hastened: 0,

    /* 2026-12-18: idle creatures in sight stepped at half rate (steps taken, each covering IDLE_EVERY ticks) */
    lazy: 0 };
  /* MP-04-04b: each camp's trip under way and when it may send the next; trips and settled fights draw from their own stream
     (src/patrols.js: SIM.stream 'patrols'), so they shift no other dice */
  readonly trips = new Map<string, Trip>();
  private sortieAt = new Map<string, number>();
  private grounds = new Map<string, { x: number; y: number; n: number; key: string }[]>();
  private prng: SimRng;
  private hues: SimRng;
  private quals: SimRng;   // owner 12-19: quality grades draw from their own stream ('quality'), so no other dice move   // owner 12-19: a respawn's rare coat draws from its own stream ('hues'), so no other dice move
  private hrng: SimRng;   // MP-04-04c: whether one hides draws from its own stream ('hiding'), so no other dice move
  private chasePlans = 0;   // chase searches this tick (CHASE.perTick)
  private retPlansTick = 0;   // 2026-12-17: walks home planned this tick (RETURN.perTick)
  private retLeft = 0; private retUntil = 0;   // and what is left of this tick's search budget for them (RETURN.nodes, RETURN.ms)
  private mul = 1;   // MP-04-04b: steps taken at once by the creature being stepped (2 out of everyone's sight, every other tick)
  get now() { return this.t; }
  /* 2026-12-18: an idle creature that may walk at half rate (IDLE_EVERY) while in sight: nothing about it needs a look every tick */
  /* 2026-12-24 (shared/movement.js FETCH): who is running for help (to whom, where it was struck, by whom), who was fetched and is on the
     way there or fights away from home because of it, and when each last ran. Kept beside the creatures, not on them: next to nobody is in
     here, so the tick pays only for an empty map. Never saved. */
  private runners = new Map<Creature, { to: Creature; foe: number; x: number; y: number; until: number }>();
  private rallies = new Map<Creature, { x: number; y: number; until: number; there: boolean }>();
  private ranAt = new WeakMap<Creature, number>();
  static idleLazy(c: Creature) { return !c.pet && !c.practice && !c.lured && !c.held && !c.hidden && !c.trip && !c.raid && !c.feed; }

  constructor(readonly realmId: string, private terrain: Terrain, private data: PopulationData, private SIM: SimApi, private clock: Clock, private host: CreatureHost, seed = 1999, busyRespawn = false) {
    this.rng = SIM.stream(seed, 'creatures:' + realmId);
    this.factions = SIM.newFactions(SIM.FACTION_RULES);
    this.spawners = data.spawners.map(s => ({ key: s.key, type: s.type, x: s.x, y: s.y, r: s.r, max: s.max, n: 0, next: 0, nightMax: s.nightMax, pack: s.pack, region: s.region, camp: s.camp, cp: undefined, boss: s.boss, delay: s.delay }));   // one object shape (born)
    if (busyRespawn) this.hunting = new HuntingGrounds(data.spawners as HuntSpawner[], t => data.species[t].resp || 90);   // PL-07-01: off unless BUSY_RESPAWN
    for (const d of data.camps || []) this.camps.set(d.id, this.newCamp(d));
    for (const s of this.spawners) if (s.camp) s.cp = this.camps.get(s.camp);
    this.prng = SIM.stream(seed, 'patrols:' + realmId);
    this.hrng = SIM.stream(seed, 'hiding:' + realmId);
    this.hues = SIM.stream(seed, 'hues:' + realmId);
    this.quals = SIM.stream(seed, 'quality:' + realmId);
    for (const id of this.camps.keys()) this.sortieAt.set(id, 60 + this.prng() * 120);   // ecology.js ecoGenerate: the first trip a minute or three in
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
    if (COL.houseAt(this.terrain.world, x, y)) return false;   // MP-08h-02: the wild never walks into a player house (its open doorway included)
    const fx = Math.floor(x), fy = Math.floor(y); return !(this.data.ground[fy * this.data.W + fx] & 1);
  }
  prot(x: number, y: number) { const fx = Math.floor(x), fy = Math.floor(y); return fx >= 0 && fy >= 0 && fx < this.data.W && fy < this.data.H && (this.data.ground[fy * this.data.W + fx] & 1) === 1; }
  private noSpawn(x: number, y: number) { const fx = Math.floor(x), fy = Math.floor(y); return fx < 0 || fy < 0 || fx >= this.data.W || fy >= this.data.H || (this.data.ground[fy * this.data.W + fx] & 3) !== 0; }
  /* game.js los: no sight-blocking tile on the line, sampled every quarter tile (MP-05-06b: nor a Wall of Stone, fieldBlocksSight; MP-08h-02: nor a house wall; O-01: nor a town wall or a shut door) */
  los(ax: number, ay: number, bx: number, by: number) {
    const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / .25), w = this.terrain.world, fld = !!(w.fld && w.fld.size);
    for (let i = 1; i < n; i++) { const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n; if (this.data.sightBlock[COL.tileAt(w, Math.floor(x), Math.floor(y))]) return false; if (fld && COL.fieldAt(w, x, y) === 2) return false; }
    if (COL.houseSight(w, ax, ay, bx, by)) return false;   // MP-08h-02: a house's walls stop sight as they stop walking (its doorway does not)
    if (COL.sightWall(w, ax, ay, bx, by)) return false;   // O-01 (PL-05 audit): the town kit's walls and corners, and the realm's shut doors (game.js los: sightCut)
    return true;
  }
  /* a pet walks where its owner walks: protected (town) ground keeps out only the wild (game.js canStand: kind 'mon') */
  petStand(x: number, y: number) { const w = this.terrain.world; return COL.canStand(w, x, y) && !COL.houseAt(w, x, y); }   // MP-08h-03 (review M6): a pet or summon never walks or jumps into a house; it waits by the door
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
    const s = Math.min(away ? Infinity : l, spd * MOVE_SCALE * STEP * this.mul);
    const J = c.side || (c.side = {}), sx = c.s.x, sy = c.s.y, ok = MV.sideOk(J, sx, sy, tx, ty); let mv = -1, side = false;
    if (!away && ok && c.state !== 'idle' && this.host.bodiesNear) { const [ux, uy] = crowdDir(this.host.bodiesNear, this.realmId, c, dx / l, dy / l, STEP * this.mul, this.t, tx, ty, spd * MOVE_SCALE, c.target || -1, c.state === 'stalk' ? 'creature' : '');   // 2026-12-14 (game.js aiMon step): round a packmate or a passer-by, never round its quarry (on the hunt, round its packmates alone: never politely round a traveller or a character it might go for); not while it grazes or wanders about home (the push apart, separate, keeps a herd from standing in itself, and the tick stays cheap)
      if (ux !== dx / l || uy !== dy / l) { const x0 = c.s.x, y0 = c.s.y; mv = this.moveBy(c, ux * s, uy * s); if (mv < s * MV.CROWD.free) { c.s.x = x0; c.s.y = y0; mv = -1; } } }   // walled that way: straight on
    if (mv < 0) mv = c.pet ? MV.walk((x, y) => this.foot(c, x, y), c.s, dx / l * s, dy / l * s) : this.moveBy(c, dx / l * s, dy / l * s);   // a pet takes a doorway as its owner does (issue #732)
    if (!ok && MV.sideStay(J, s, sx, sy, c.s.x, c.s.y)) { c.s.x = sx; c.s.y = sy; mv = 0; }   // held: no way on, so it stands (shared/movement.js SIDE)
    if (ok && mv < s * .3) { side = true; mv += this.moveBy(c, -dy / l * s, dx / l * s); }
    if (side || J.t !== undefined) MV.sideNote(J, this.t, side, sx, sy, c.s.x, c.s.y, tx, ty);
    c.speed = Math.max(c.speed, mv / (STEP * this.mul)); c.s.sect = MV.facing(c.s.sect, dx / l, dy / l) ?? c.s.sect;
    return mv;
  }
  /* a chase (2026-12-14, game.js monChaseStep): straight at the quarry, as before; once that gets it nowhere for half a second (a
     fence, a wall or a building between them), round it on a short tile path (the townsfolk's ground, this creature's footing), planned again as the
     quarry moves; a quarry it cannot reach within the box is given up after CHASE.giveUp s (-1: it goes home) */
  private chaseTo(c: Creature, tx: number, ty: number, spd: number, wild = false): number {
    const C = c.chaseNav || (c.chaseNav = { clear: true, clearAt: 0, path: null, wi: 1, gx: 0, gy: 0, planAt: 0, failT: 0, seenAt: this.t, sp: null });
    if (!C.clear && this.t >= C.clearAt) { C.clearAt = this.t + CHASE.recheck; C.clear = this.freeFor(c, c.s.x, c.s.y, tx, ty); }   // routing: straight again once the line is clear
    if (C.clear) { C.path = null; C.failT = 0; const mv = this.stepTo(c, tx, ty, spd);
      if (!C.sp) C.sp = { t: this.t, x: c.s.x, y: c.s.y };
      else if (this.t - C.sp.t >= .5) { const stuck = Math.hypot(c.s.x - C.sp.x, c.s.y - C.sp.y) < spd * MOVE_SCALE * .12; C.sp = null;
        if (stuck && wild) { if ((C.stalls = (C.stalls || 0) + 1) >= 4) { C.stalls = 0; return -1; } }   // a hunt of another creature: no search, it gives up after 2 s held (game.js)
        else if (stuck) { C.clear = false; C.clearAt = this.t + 2; } else C.stalls = 0; }   // straight but not getting on (a fence, a wall): route, for 2 s at least (open ground costs no line test)
      return mv; }
    if (this.t >= C.planAt && (!C.path || Math.hypot(C.gx - tx, C.gy - ty) > CHASE.moved) && this.chasePlans < CHASE.perTick) {
      C.planAt = this.t + CHASE.replan; C.gx = tx; C.gy = ty; C.wi = 1; C.path = this.pathFor(c, tx, ty); this.chasePlans++;
      if (C.path) C.failT = 0; else if (!C.failT) C.failT = this.t;
    }
    if (!C.path || (C.wi >= C.path.length - 1 && Math.hypot(C.path[C.path.length - 1][0] - c.s.x, C.path[C.path.length - 1][1] - c.s.y) < .35)) {   // no path, or at its end and still not beside the quarry: as near as it gets
      if (!C.failT) C.failT = this.t; if (this.t - C.failT > CHASE.giveUp) return -1; return this.stepTo(c, tx, ty, spd); }
    const P = C.path;
    while (C.wi < P.length - 1) { const l = Math.hypot(P[C.wi][0] - c.s.x, P[C.wi][1] - c.s.y); if (l < .05 || (l < .35 && this.freeFor(c, c.s.x, c.s.y, P[C.wi + 1][0], P[C.wi + 1][1]))) C.wi++; else break; }   // no turning early round a corner (game.js navStep)
    const [wx, wy] = P[Math.min(C.wi, P.length - 1)]; return this.stepTo(c, wx, wy, spd);
  }
  private freeFor(c: Creature, ax: number, ay: number, bx: number, by: number) { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 6)); for (let i = 1; i <= n; i++) if (!this.foot(c, ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false; return true; }
  /* held where it stands on purpose: a bind or a Paralyzing Blow (rootUntil), a tamer's hold (held). Not a navigation failure. */
  private immobile(c: Creature) { return !!((c.rootUntil && c.rootUntil > this.t) || (c.held && c.held > this.t)); }
  /* 2026-12-17 (AI-01/AI-02): one step home (or back to its trip's anchor). Straight while that gains ground; round on a tile path
     once a window gains none (RETURN). The window pauses while the creature is held, so a bind never counts as stuck. */
  private returnTo(c: Creature, bx: number, by: number, hd: number, spd: number) {
    const R = c.retNav || (c.retNav = { path: null, wi: 1, planAt: 0, route: false, prog: null, stuck: 0, gx: bx, gy: by });
    if (R.gx !== bx || R.gy !== by || (R.prog && this.t - R.prog.t > RETURN.window * 3)) { R.gx = bx; R.gy = by; R.path = null; R.search = undefined; R.route = false; R.prog = null; R.stuck = 0; }   // a new goal (a trip's anchor), or a walk home begun afresh
    if (this.immobile(c)) { R.prog = null; return; }   // held: the clock starts again once it can move
    if (!R.prog) R.prog = { t: this.t, d: hd };
    else if (this.t - R.prog.t >= RETURN.window) {
      if (hd < R.prog.d - RETURN.gain) R.stuck = 0;
      else { R.stuck++; this.stats.retStalls++; if (!R.route) { R.route = true; R.planAt = 0; } else if (R.path) R.planAt = Math.min(R.planAt, this.t); }   // on a route and still nothing: plan again from here
      R.prog = { t: this.t, d: hd };
    }
    if (R.stuck >= RETURN.putBack && !this.seen(c) && this.stand(bx, by)) {   // out of everyone's sight, as game.js: back where it belongs
      c.s.x = bx; c.s.y = by; c.retNav = undefined; this.stats.stuckHomes++; return; }
    if (!R.route) { this.stepTo(c, bx, by, spd); return; }
    if (!R.search && this.t >= R.planAt && this.retPlansTick < RETURN.perTick) {
      const k = hd > RETURN.leg ? RETURN.leg / hd : 1; R.tx = c.s.x + (bx - c.s.x) * k; R.ty = c.s.y + (by - c.s.y) * k;   // a long way home goes in legs
      R.search = this.searchFor(c, R.tx, R.ty); this.retPlansTick++; this.stats.retPlans++; R.planAt = Infinity;
    }
    if (R.search) {   // the search runs in slices from the realm's budget for walks home, over as many ticks as it needs
      const S = R.search, st = this.sliceRet(S);
      if (st !== 'running') { R.search = undefined;
        if (st === 'found' && S.path) { R.path = this.pathOf(c, S.path, R.tx!, R.ty!); R.wi = 1; R.planAt = this.t + RETURN.retry * 4; }
        else { R.path = null; R.planAt = this.t + RETURN.retry; this.stats.retNoPath++; } }
    }
    const P = R.path;
    if (!P) { this.stepTo(c, bx, by, spd); return; }
    while (R.wi < P.length - 1) { const l = Math.hypot(P[R.wi][0] - c.s.x, P[R.wi][1] - c.s.y); if (l < .05 || (l < .35 && this.freeFor(c, c.s.x, c.s.y, P[R.wi + 1][0], P[R.wi + 1][1]))) R.wi++; else break; }
    const last = P[P.length - 1];
    if (R.wi >= P.length - 1 && Math.hypot(last[0] - c.s.x, last[1] - c.s.y) < .35) {   // the leg is walked: straight again (a new window decides)
      R.path = null; R.route = hd > 1.2 && Math.hypot(last[0] - bx, last[1] - by) > 1; R.planAt = this.t; this.stepTo(c, bx, by, spd); return; }
    const [wx, wy] = P[Math.min(R.wi, P.length - 1)]; this.stepTo(c, wx, wy, spd);
  }
  /* a search's next slices from the realm's budget for walks home (and, since stage 5, pets' walks): RETURN.nodes and RETURN.ms a tick */
  private sliceRet(S: any): string {
    let st: string = S.status;
    while (st === 'running' && this.retLeft > 0 && performance.now() < this.retUntil) { const e0 = S.expanded; st = S.step(Math.min(RETURN.slice, this.retLeft)); this.retLeft -= Math.max(1, S.expanded - e0); }
    return st;
  }
  /* 2026-12-17 (AI audit stage 5): a pet or a summon walking to a goal that moves (the spot behind its owner, its quarry). Straight
     while that gains ground or the line is open (an owner walking off is not a fence); once a window gains none with the line blocked,
     round on a tile path from the walks-home budget (sliced, RETURN), planned again when the goal has moved FOLLOW.moved m. Never a jump. */
  private followTo(c: Creature, gx: number, gy: number, spd: number) {
    const F = c.petNav || (c.petNav = { path: null, wi: 1, planAt: 0, route: false, prog: null, stuck: 0, gx, gy });
    if (F.prog && this.t - F.prog.t > FOLLOW.window * 3) { F.prog = null; F.route = false; F.path = null; F.search = undefined; }   // stage 6: a walk begun afresh (it was walking straight or still)
    if (this.immobile(c)) { F.prog = null; return; }
    const d = Math.hypot(gx - c.s.x, gy - c.s.y), P0 = F.path;
    const m = P0 && F.rest ? Math.hypot(P0[F.wi][0] - c.s.x, P0[F.wi][1] - c.s.y) + F.rest[F.wi] : d;   // on a path, ground gained along it (by a gate it first walks away)
    if ((F.path || F.search) && Math.hypot(F.gx - gx, F.gy - gy) > FOLLOW.moved) { F.path = null; F.search = undefined; F.planAt = Math.min(F.planAt, this.t); }   // the goal moved on: plan again
    if (!F.prog) F.prog = { t: this.t, d: m };
    else if (this.t - F.prog.t >= FOLLOW.window) {
      if (m < F.prog.d - RETURN.gain) F.stuck = 0;
      else if (!this.freeFor(c, c.s.x, c.s.y, gx, gy)) { F.stuck++; this.stats.petStalls++; if (!F.route) { F.route = true; F.planAt = this.t; } else if (F.path) { F.path = null; F.planAt = this.t; } }   // held by something in the way
      F.prog = { t: this.t, d: m };
    }
    if (!F.route) { this.stepTo(c, gx, gy, spd); return; }
    if (!F.search && !F.path && this.t >= F.planAt && this.retPlansTick < RETURN.perTick) {
      F.gx = gx; F.gy = gy; F.search = this.searchFor(c, gx, gy); this.retPlansTick++; this.stats.petPlans++; F.planAt = Infinity; }
    if (F.search) { const S = F.search, st = this.sliceRet(S);
      if (st !== 'running') { F.search = undefined;
        if (st === 'found' && S.path) { const Q = F.path = this.pathOf(c, S.path, F.gx, F.gy); F.wi = 1; F.planAt = this.t + FOLLOW.replan; F.prog = null; F.rest = Q.map(() => 0); for (let i = Q.length - 2; i >= 0; i--) F.rest[i] = F.rest[i + 1] + Math.hypot(Q[i + 1][0] - Q[i][0], Q[i + 1][1] - Q[i][1]); }
        else { F.path = null; F.planAt = this.t + RETURN.retry; this.stats.petNoPath++; } } }
    const P = F.path;
    if (!P) { this.stepTo(c, gx, gy, spd); return; }
    while (F.wi < P.length - 1) { const l = Math.hypot(P[F.wi][0] - c.s.x, P[F.wi][1] - c.s.y); if (l < .05 || (l < .35 && this.freeFor(c, c.s.x, c.s.y, P[F.wi + 1][0], P[F.wi + 1][1]))) F.wi++; else break; }
    const last = P[P.length - 1];
    if ((F.wi >= P.length - 1 && Math.hypot(last[0] - c.s.x, last[1] - c.s.y) < .35) || this.freeFor(c, c.s.x, c.s.y, gx, gy)) {   // walked, or round the corner with the goal in the open: straight again
      F.path = null; F.route = false; F.stuck = 0; F.prog = null; this.stepTo(c, gx, gy, spd); return; }
    const [wx, wy] = P[Math.min(F.wi, P.length - 1)]; this.stepTo(c, wx, wy, spd);
  }
  private pathFor(c: Creature, tx: number, ty: number): number[][] | null {
    const S = this.searchFor(c, tx, ty); if (S.step(CHASE.nodes) !== 'found' || !S.path) return null;
    return this.pathOf(c, S.path, tx, ty);
  }
  private searchFor(c: Creature, tx: number, ty: number) {
    const G = groundOf(this.terrain.world), [sx, sy] = G.snap(c.s.x, c.s.y), [gx, gy] = G.snap(tx, ty), pad = CHASE.pad, W = G.w.W, H = G.w.H;
    return newSearch({ sx, sy, gx, gy, passable: (x, y) => G.passable(x, y) && this.foot(c, x + .5, y + .5), canStep: G.canStep, minCost: 1, maxNodes: CHASE.nodes, goalR: 1.5,
      bounds: [Math.max(0, Math.min(sx, gx) - pad), Math.max(0, Math.min(sy, gy) - pad), Math.min(W - 1, Math.max(sx, gx) + pad), Math.min(H - 1, Math.max(sy, gy) + pad)] });
  }
  private pathOf(c: Creature, tiles: number[][], tx: number, ty: number) {
    const p = smooth(tiles, (ax, ay, bx, by) => this.freeFor(c, ax + .5, ay + .5, bx + .5, by + .5)).map(([x, y]) => [x + .5, y + .5]); p.push([tx, ty]); return p;
  }
  private face(c: Creature, tx: number, ty: number) { const dx = tx - c.s.x, dy = ty - c.s.y, l = Math.hypot(dx, dy); if (l > .05) c.s.sect = MV.facing(c.s.sect, dx / l, dy / l) ?? c.s.sect; }

  private activity(c: Creature, period: string) { return this.SIM.activityOf(c.d.hours || 'always', period); }
  /* would this creature go after a player? (ecology.js ecoEnemy against the adventurers' faction) */
  enemyOfPlayers(d: Species) { return this.enemyOf(d, PLAYER_FACTION); }
  /* UOR-1d: a hostile creature that is idle, returning or stalking turns on an escorted traveller (a townsperson: the 'citizens'): it
     keeps to them for a few seconds (the next look would otherwise go back to the nearest character). false: it would not, or it is busy. rob: a robber's own choice, whatever
     its faction makes of townspeople (rescue.ts: brigands and the people on the road) */
  lureFolk(c: Creature, nid: number, secs: number, rob = false): boolean {
    if (c.dead || c.pet || c.summon || c.practice || c.state === 'tele' || c.state === 'rec' || c.state === 'flee' || (!rob && !this.enemyOf(c.d, 'citizens')) || this.calm(c)) return false;
    if (c.state !== 'stalk' || c.target !== nid) { c.state = 'stalk'; c.target = nid; c.why = 'after a traveller on the road'; c.act = 'after a traveller'; }
    c.lure = this.t + secs; return true;
  }
  /* would this creature fight someone of faction fc? (ecology.js ecoEnemy; MP-04-02b: the townsfolk are 'citizens') */
  enemyOf(d: Species, fc: string) {
    if (d.temper === 'timid' || d.temper === 'passive') return false;
    const f = d.f || 'wildlife';
    if (d.temper === 'territorial') return !this.factions.friendly(f, fc) && f !== fc;
    return this.factions.hostile(f, fc);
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
    const nid = this.host.nextNid();
    const c: Creature = {
      /* 2026-12-23 (tick cost at 200 players): what the tick reads of every creature near anyone comes first, so that it lies together
         in memory: of most it reads nothing else */
      kind: 'creature', dead: false, liveTick: -1, lone: 0, inView: this.ticks, pet: undefined, practice: undefined, lured: undefined, held: undefined, state: 'idle', feed: undefined, speed: 0, changed: true, hidden: false,
      nid, realmId: this.realmId, s: { x, y, sect }, cell: -1, slot: -1, thinkAt: -1, summon: undefined, trip: undefined, raid: undefined, d, leader,
      id: id || this.host.actorId(this.realmId, 'mon:' + s.type), type: s.type, sp: s, home: { x: hx, y: hy }, hp: d.hp, max: d.hp,
      act: 'idle', target: 0, threat: 0, fleeUntil: 0, fleeT0: 0, preyTired: 0, wx: hx, wy: hy, wt: 0, wStuck: 0, seenAt: -99, why: '',
      st: 0, lastHurt: -99, ward: d.ward || 0, fleeDone: false, mode: 'melee', aim: { x, y }, wardAt: 0, r2At: 0,
      fedAt: this.t - this.prng() * (d.sated || 300), wildThinks: 0, anchor: null, near: undefined, settledAt: undefined, shout: undefined,
      /* 2026-12-18 (tick cost at 200 players): every field set later on some creatures is here from birth, so all creatures share one
         object shape; added one by one in any order they made ~75 shapes, and every look at a creature in the step went the slow way */
      ghStruck: undefined, ghTold: undefined, discord: undefined, crowd: undefined, retNav: undefined, petNav: undefined, chaseNav: undefined, side: undefined, led: undefined, wfx: undefined, ccr: undefined,
      rootUntil: undefined, pinUntil: undefined, slowUntil: undefined, pcd: undefined, movedAt: undefined, poison: undefined, mg: undefined,
      q: undefined, hue: undefined, jumped: undefined, fleeSide: undefined, fleeSideT: undefined, fleeProg: undefined, cornerUntil: undefined, passing: undefined, gm: undefined, pacified: undefined, provoked: undefined, bag: undefined, lure: undefined, aloft: undefined, calmAt: -1e9, fightAt: -99, spurned: undefined };   // ecology.js spawnTick: some come into the world hungry; a newcomer counts as in sight until the next look round
    if (leader) leader.led = true;
    this.creatures.add(c); this.byNid.set(c.nid, c); this.host.place(c); s.n++; return c;
  }
  /* one spawn at a spawner: a creature, or its pack behind a leader, up to the cap. Returns how many came. */
  private spawnInto(s: Spawner, boot: boolean, cap: number): number {
    const at = this.spot(s, boot); if (!at) return 0; const [x, y] = at;
    const n = Math.min(s.pack || 1, cap - s.n); let leader: Creature | null = null;
    for (let i = 0; i < n; i++) {
      const px = x + i * .8, py = y + i * .5, ok = this.stand(px, py);
      const c = this.born(s, ok ? px : x, ok ? py : y, Math.floor(this.rng() * 8), x, y, leader);
      if (c.d.hideChance && this.hrng() < c.d.hideChance) c.hidden = true;   // MP-04-04c (ecology.js spawnTick): some lie hidden from the start
      if (this.host.quality) { const q = this.host.quality(c.type, c.d, this.quals); if (q !== null) c.q = q; }   // owner 12-19: born to a quality grade (boot fill and respawns)
      if (!boot && this.host.rareHue) { const h = this.host.rareHue(c.type, c.d, this.hues); if (h) { c.hue = h; this.stats.rareHues++; } }   // owner 12-19: a respawn (never the boot fill) may come in a rare coat
      if (!leader && n > 1) leader = c;
      this.stats.spawned++; this.campJoined(s);
    }
    return n;
  }
  private capOf(s: Spawner, night: boolean) { return night && s.nightMax ? s.nightMax : s.max; }
  private respOf(s: Spawner) { if (s.back) return s.back[0] + this.rng() * (s.back[1] - s.back[0]); return s.delay || ((this.data.species[s.type].resp || 90) * (.6 + this.rng() * .8)); }
  spawnTick(boot = false) {
    const night = isNight(this.clock.period());
    for (const s of this.spawners) {
      const cap = this.capOf(s, night);
      if (s.n >= cap || (!boot && this.t < s.next)) continue;
      if (s.cp && !s.cp.canSpawn(this.t)) continue;   // MP-04-04a: a cleared camp stays silent, then trickles back
      s.next = this.t + this.respOf(s);
      const speed = this.hunting && !boot ? this.hunting.speedAt(s, this.t) : 1;
      if (speed > 1) { s.next = this.t + Math.max(BUSY.minS, (s.next - this.t) / speed); this.stats.hastened++; }
      const came = this.spawnInto(s, boot, cap);
      if (!came && speed > 1) s.next = Math.min(s.next, this.t + BUSY.retryS);   // someone stood in sight of every place: soon again
    }
  }
  /* one creature of a spawner's species at a given point (tests, and later game-master tools); null if it cannot stand there */
  spawnAt(key: string, x: number, y: number): Creature | null {
    const s = this.spawners.find(o => o.key === key); if (!s || !this.stand(x, y)) return null;
    return this.born(s, x, y, 0, x, y, null);
  }
  /* SBX-8 (gmevents.ts): a Game Master event's creature of any species, at a point it can stand on (town ground too, never in a house),
     with its own copy of the species (its name, its event, whether it drops loot). Its spawner (gm:<type>) never fills by itself
     (max 0) and the creature is never saved (pack). */
  gmAt(type: string, x: number, y: number, o: { ev: string; name: string; loot: boolean; gm: string; hue?: string }): Creature | null {
    const base = Object.prototype.hasOwnProperty.call(this.data.species, type) ? this.data.species[type] : null; if (!base || !this.petStand(x, y)) return null;
    const key = 'gm:' + type; let s = this.spawners.find(v => v.key === key);
    if (!s) { s = { key, type, x, y, r: 0, max: 0, n: 0, next: 0 }; this.spawners.push(s); }
    const d: Species = Object.assign({}, base, { n: o.name || base.n, gmEv: o.ev, gmBy: o.gm, gmLoot: o.loot });
    const c = this.born(s, x, y, Math.floor(this.rng() * 8), x, y, null, undefined, d);
    c.gm = o.ev; if (o.hue && RH.ok(type, o.hue)) c.hue = o.hue; this.stats.spawned++; return c;   // owner 12-19: an event's rare coat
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
    for (const d of [.04, .02, .0499]) for (const [ox, oy] of [[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, d], [d, -d], [-d, -d]]) if (this.stand(x + ox, y + oy)) return [x + ox, y + oy];
    return null;
  }
  clear() { for (const c of [...this.creatures]) this.remove(c); }
  /* MP-05-09d: a called creature pulled back (a bowl's bound daemon after its time): gone like a creature that sank */
  banish(c: Creature) { if (!this.creatures.has(c)) return false; this.remove(c); return true; }   // left without dying: no clearance
  /* random camps (wildcamps.ts): a creature gets another place to call home, and walks there as any creature going home does (returnTo;
     settle() when nobody is near). near: it roams that close round it instead of its kind's territory; undefined: its own again.
     It leaves its pack and its pack lets it go; back with its own spawner's others it falls in behind one of them (rejoin). */
  rehome(c: Creature, x: number, y: number, near?: number, rejoin = false) {
    if (c.led) for (const o of this.creatures) if (o.leader === c) o.leader = null;
    this.unrally(c); c.leader = null; c.home = { x, y }; c.anchor = null; c.feed = undefined; c.retNav = undefined; c.wt = 0; c.near = near;
    if (rejoin && (c.sp.pack || 1) > 1) for (const o of this.creatures) if (o !== c && o.sp === c.sp && !o.leader && !o.near && !o.pet && !o.dead) { c.leader = o; o.led = true; break; }
    if (c.state === 'idle' || c.state === 'return') { c.state = 'return'; c.hidden = false; c.why = 'on its way'; }
  }
  /* boot: fill every spawner (the game's boot fill), a few passes so packs and crowded spawners settle */
  fill() { for (let k = 0; k < 4; k++) this.spawnTick(true); }
  private remove(c: Creature, died = false) {
    if (c.sp.camp && this.host.creatureGone) this.host.creatureGone(c, died);   // MP-04-01c: a raider's haul falls with it (a camp creature: it may carry after the raid is over)
    this.unrally(c); this.creatures.delete(c); this.byNid.delete(c.nid); c.sp.n--; this.campLeft(c.sp, died); this.host.unplace(c); this.host.releaseId(this.realmId, c.id);
    const tr = c.trip; if (tr) { if (tr.leader === c) this.endTrip(tr, died ? 'fallen' : 'gone'); else { tr.was.delete(c); c.trip = undefined; } }   // a patrol leader killed on the road ends the patrol (ecology.js ecoDied)
    /* GA2 (gameplay audit II, tick spikes): only a creature that ever led others can be anyone's leader or a trip's remembered leader;
       every other death skips the walk over the whole population (about 3,300 creatures a realm), which made a burst of kills cost
       ~0.4 ms each */
    if (c.led) for (const o of this.creatures) { if (o.leader === c) o.leader = null; if (o.trip) { const w = o.trip.was; if (w.get(o) === c) w.set(o, null); } }
  }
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
    this.t += STEP; this.ticks++; this.chasePlans = 0; this.retPlansTick = 0; this.retLeft = RETURN.nodes; this.retUntil = performance.now() + RETURN.ms;
    if (this.ticks % SPAWN_EVERY === 0) { this.spawnTick(false); this.sinkTick(); }
    const period = this.clock.period(), dark = this.clock.dark();
    if (this.ticks % SEEN_EVERY === 1) this.host.activeCreatures(this.realmId, SEEN_RADIUS, c => { c.inView = this.ticks; });   // MP-04-04b: who could be seen
    let active = 0;
    this.host.activeCreatures(this.realmId, ACTIVE_RADIUS, c => {
      /* the list is gathered before anyone steps: one killed earlier in this tick (bitten by another creature, a camp fight) is skipped,
         never stepped and never put back on the grid. Put back, it lingered there for good, an undead body that stepped, chased and
         was seen every tick, one more every few minutes; after hours the creatures' step cost doubled (24 h staging soak, 4.5 h) */
      if (c.dead) return;
      active++; c.liveTick = this.ticks; c.lone = 0;
      if (c.d.flies && !c.pet && this.flight(c)) { c.speed = 0; c.changed = false; return; }   // a dragon circling over its lair
      /* MP-04-04b (src/tiers.js tier B): one near a character but out of anyone's sight (beyond SEEN_RADIUS) does not roam: at rest
         it waits as the creatures farther off do, and it notices a character long before that character could reach it; chasing,
         running or walking home it steps every other tick, twice as far. A pet, a practice drill, a herded or held creature and an
         attack being wound up always step every tick. */
      const far = !this.seen(c) && !c.pet && !c.practice && !c.lured && !c.held && c.state !== 'tele' && c.state !== 'rec';
      if (far && c.state === 'idle' && !c.feed && !(this.rallies.size && this.rallies.has(c))) { c.speed = 0; c.changed = false; return; }
      if (far && (this.ticks + c.nid) % 2) return;
      /* 2026-12-18 (tick cost at 200 players): one in sight but idle, with nobody to go for (grazing, roaming about home, following its
         leader, asleep), walks every other tick, twice as far: the same pace and path, shown at 10 moves a second, which the client's
         120 ms interpolation draws as smoothly as 20. It still looks round on its own beat (thinkAt), so it notices a character, a
         predator or prey exactly as before, and from that look on it steps every tick. A pet, a practice drill, a herded, held or
         hidden one (an ambush is checked every tick), one on a trip or a raid always steps every tick (IDLE_EVERY). */
      let lazy = !far && c.state === 'idle' && Population.idleLazy(c), thought = false;
      if (lazy && this.t >= c.thinkAt) {   // its look comes first, so a creature that sees something steps this very tick at the full rate
        this.nextLook(c); this.think(c, period, dark); this.stats.thinks++; thought = true;
        if (c.state !== 'idle') lazy = false;
      }
      if (lazy && (this.ticks + c.nid) % IDLE_EVERY) { c.changed = false; return; }   // nothing to do about anyone: it walks on next tick
      this.mul = far || lazy ? IDLE_EVERY : 1;
      if (lazy) this.stats.lazy++;
      const x0 = c.s.x, y0 = c.s.y, sp0 = c.speed, sect0 = c.s.sect; c.speed = 0;
      if (c.pet) this.petAct(c);   // MP-05-07: a pet does as its owner says
      else if (c.held && c.held > this.t && c.state !== 'tele' && c.state !== 'rec') c.act = 'held';   // game.js aiMon: a creature being tamed holds still
      else if (c.lured && this.lureAct(c)) { /* MP-05-07b: herded, it walks where it was sent */ }
      else {
        if (c.hidden && !this.calm(c) && this.ambush(c)) { /* MP-04-04c: it sprang out of hiding and winds its blow up at once */ }
        else if (!thought && this.t >= c.thinkAt) { this.nextLook(c); this.think(c, period, dark); this.stats.thinks++; }
        this.act(c, period);
      }
      const still = c.s.x === x0 && c.s.y === y0; if (!still || (this.ticks + c.nid) % 4 === 0) this.separate(c, still ? (lazy ? 4 / IDLE_EVERY : 4) : 1);   // lazy: as often, and as far, as every tick (mul doubles the push)   // MP-04-04b: one standing still is pushed apart every fourth tick, four times as far (the same pace, a quarter of the looking)
      c.changed = c.s.x !== x0 || c.s.y !== y0 || c.s.sect !== sect0 || (c.speed === 0) !== (sp0 === 0) || !!c.jumped; c.jumped = false;
      if (c.dead) return;   // it died in its own turn (a blow it drew): already off the grid
      if (c.s.x !== x0 || c.s.y !== y0) { c.movedAt = this.t; this.host.place(c); }
    });
    this.mul = 1;
    this.stats.active = active;
    if (this.bolts.length) this.boltsLand();
    if (this.ticks % SPAWN_EVERY === 4) this.campTick(period);   // MP-04-04b: trips and fights out of everyone's sight; each once a second on a tick of its own, not all with the spawners (tick cost, 2026-12-23)
    if (this.ticks % SPAWN_EVERY === 12) this.encTick();   // past SEEN_EVERY: a newcomer counts as in sight until then
  }
  /* a wild dragon's flight (shared/dragons.js FLIGHT; src/dragons.js drgFly), for show: at home, whole and with nobody near for a
     while it takes to the air, and it comes down when someone comes within FLIGHT.near, well beyond every weapon and spell. Its place
     is its lair's all the time; only the flag changes (clients draw the circle). true: it is in the air */
  private flight(c: Creature): boolean {
    let near = false; this.host.playersNear(this.realmId, c.s.x, c.s.y, DR.FLIGHT.near, p => { if (!p.ghost && !p.hidden) near = true; });
    if (c.aloft) { if (near) this.land(c); return !!c.aloft; }
    if (near || c.state !== 'idle' || c.hp < c.max || c.lured || (c.held && c.held > this.t) || this.calm(c)) { c.calmAt = this.t; return false; }
    if (this.t - c.calmAt < DR.FLIGHT.quiet) return false;
    c.aloft = true; c.act = 'circling'; c.target = 0; this.host.event(this.realmId, c.s.x, c.s.y, { k: 'soar', a: c.nid }); return true;
  }
  private land(c: Creature) {
    if (!c.aloft) return; c.aloft = undefined; c.calmAt = this.t; c.held = this.t + DR.FLIGHT.landing; c.thinkAt = c.held;
    this.host.event(this.realmId, c.s.x, c.s.y, { k: 'land', a: c.nid, dur: DR.FLIGHT.landing });
  }
  /* a dragon's breath lands (shared/dragons.js BREATH): everyone living in the cone and in its sight, once each: characters, and the
     pets and summons with them; a Greenhand it holds back from is spared unless it is the one it fights */
  private breathe(c: Creature) {
    const b = c.d.breath!, dx = c.aim.x - c.s.x, dy = c.aim.y - c.s.y, dmg = DR.breathDmg(b.dmg, c.hp, c.max), hit: number[] = []; this.stats.breaths++;
    this.host.event(this.realmId, c.s.x, c.s.y, { k: 'breath', a: c.nid, el: b.el, x: +c.s.x.toFixed(2), y: +c.s.y.toFixed(2), tx: +c.aim.x.toFixed(2), ty: +c.aim.y.toFixed(2) });
    const inside = (s: { x: number; y: number }) => DR.inCone(c.s.x, c.s.y, dx, dy, s.x, s.y) && this.los(c.s.x, c.s.y, s.x, s.y);
    this.host.playersNear(this.realmId, c.s.x, c.s.y, DR.BREATH.len, p => { if (!p.ghost && !p.hidden && inside(p.s) && !this.prot(p.s.x, p.s.y) && (p.nid === c.target || !this.held(c, p))) hit.push(p.nid); });
    this.host.creaturesNear(this.realmId, c.s.x, c.s.y, DR.BREATH.len, o => { if (o.pet && !o.dead && inside(o.s)) hit.push(o.nid); });
    for (const nid of hit) { this.stats.strikes++; this.host.creatureStrikes(c, nid, dmg, DR.BREATH.circle); }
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
  private separate(c: Creature, k = 1) {
    this.host.creaturesNear(this.realmId, c.s.x, c.s.y, .7, o => {
      if (o === c) return; const dx = c.s.x - o.s.x, dy = c.s.y - o.s.y, l = Math.hypot(dx, dy);
      const q = .02 * k * this.mul; if (l > 1e-6 && l < .7) this.moveBy(c, dx / l * q, dy / l * q); else if (l <= 1e-6) this.moveBy(c, (c.nid % 2 ? q : -q), 0);
    });
  }
  /* when it looks round next. Tick cost (2026-12-23): the creatures coming into sight are found every SEEN_EVERY ticks, and half of all
     look every 10 ticks exactly, so they went on looking on that same tick for good: 500 looks in it, 30 in the others. One whose look
     is overdue (it stood out of sight, or is new) takes the look after this one early, each at its own time: never later than before */
  private nextLook(c: Creature) {
    c.thinkAt = this.t - c.thinkAt > 2.5 * STEP ? this.t + (1 + c.nid % THINK_TICKS) * STEP : this.t + THINK_TICKS * STEP + (c.nid % 10) * .01;
  }
  /* look, listen, choose (ecoThink, for players: flee, stalk, or carry on) */
  private think(c: Creature, period: string, dark: number) {
    const d = c.d, act = this.activity(c, period);
    const sense = { sight: d.aggro, hear: d.hear || d.aggro * .6, nightVision: d.nv || 0 };
    const ctx = { dark, activity: act, alert: this.t - c.seenAt < 8 };
    const rng = this.SIM.senseRange(sense, ctx); const reach = Math.max(rng.sight, rng.hear, d.flight || 0) + .5;
    const enemy = this.enemyOfPlayers(d); let fleeFrom: PlayerView | null = null, fleeD = Infinity, chase: PlayerView | null = null, chaseD = Infinity;
    if (c.state === 'tele' || c.state === 'rec') return;   // an attack in progress runs its course
    if (this.calm(c)) return;   // MP-05-08c (game.js aiMon seeP): calmed by a song, it sees nobody to go for and picks no fight
    if (this.setOn(c)) return;   // MP-05-08c (game.js aiMon): provoked, it keeps to the creature it was set against
    this.host.playersNear(this.realmId, c.s.x, c.s.y, reach, p => {
      if (p.ghost || p.hidden) return; const dd = Math.hypot(p.s.x - c.s.x, p.s.y - c.s.y);   // MP-05-08a: game.js ecoSeesPlayer, Hiding
      const sensed = this.SIM.detect(sense, ctx, dd, { los: dd <= rng.sight && this.los(c.s.x, c.s.y, p.s.x, p.s.y), moving: p.speed > 1.2, noisy: false, hidden: false });
      if (!sensed) return; c.seenAt = this.t;
      if (d.temper === 'timid' && dd < (d.flight || 6) && dd < fleeD) { fleeFrom = p; fleeD = dd; }
      if (enemy && (!this.prot(p.s.x, p.s.y) || (!!c.practice && c.practice.owner === p.characterId)) && !(d.temper === 'territorial' && dd > d.aggro * (act === 'sleep' ? .5 : 1)) && dd < chaseD && !this.held(c, p)) { chase = p; chaseD = dd; }   // a practice drill goes for its own character on guarded ground too (game.js ecoSeesPlayer): Hale's barracks rats "come at you first", and online they stood idle
    });
    if (fleeFrom && (c.cornerUntil || 0) > this.t) fleeFrom = null;   // 2026-12-18: just out of a corner it ran into ('flee', fleeStuck), it walks out before it bolts again (game.js ecoApply)
    if (fleeFrom) { const p = fleeFrom as PlayerView; if (c.state !== 'flee') { c.fleeT0 = this.t; c.fleeUntil = this.t + 5 + this.rng() * 3; } c.state = 'flee'; c.threat = p.nid; c.target = 0; c.why = 'startled by a player'; this.callPack(c, null); return; }
    if (chase && (c.raid || (c.lure && c.lure > this.t)) && c.state === 'stalk' && this.host.folkView && this.host.folkView(this.realmId, c.target)) chase = null;   // MP-04-01c (ambThinkOpts): striking, a raider keeps to the merchant
    if (chase && (c.state === 'idle' || c.state === 'return' || c.state === 'stalk')) { const p = chase as PlayerView; if (c.state !== 'stalk' && this.afield(c)) c.anchor = { x: c.s.x, y: c.s.y }; c.state = 'stalk'; c.target = p.nid; c.why = d.temper === 'territorial' ? 'defends its ground' : 'enemy in sight'; this.callPack(c, p); return; }
    if (this.seen(c) && (c.state !== 'idle' || (++c.wildThinks & 1))) this.thinkWild(c, sense, ctx, rng, reach, act);   // at rest, it looks over the creatures about every other look (~0.9 s)
  }
  /* MP-04-04b: could a character see it (within SEEN_RADIUS of one, by grid cell, refreshed every SEEN_EVERY ticks)? */
  seen(c: Creature) { return this.ticks - c.inView <= SEEN_EVERY; }
  /* ---------- MP-04-04b: creatures against creatures (src/ecology.js ecoThink, ecoEnemy, ecoPreys, ecoHungry) ---------- */
  /* would c start a fight with o? faction hostility, or a territorial creature defending its ground (never its own spawner's kin) */
  enemy(c: Creature, o: Creature) {
    const d = c.d; if (d.temper === 'timid' || d.temper === 'passive' || o.sp === c.sp) return false;
    const f = d.f || 'wildlife', fo = o.d.f || 'wildlife';
    if (d.temper === 'territorial') return !this.factions.friendly(f, fo) && f !== fo;
    return this.factions.hostile(f, fo);
  }
  /* could anything happen between c's kind and o's (it runs from o, fights it or hunts it)? Cached per pair of species; the spawner
     rule (no fight with its own spawner's kin) is checked when it counts */
  private tie = new Map<Species, Map<Species, boolean>>();
  private ties(c: Creature, o: Creature) {
    let row = this.tie.get(c.d); if (!row) this.tie.set(c.d, row = new Map());
    let v = row.get(o.d);
    if (v === undefined) {
      const d = c.d, f = d.f || 'wildlife', fo = o.d.f || 'wildlife', timid = d.temper === 'timid' || d.temper === 'passive';
      v = this.preys(o.d, c) || (d.temper === 'timid') || this.preys(d, o) || (!timid && (d.temper === 'territorial' ? !this.factions.friendly(f, fo) && f !== fo : this.factions.hostile(f, fo)));
      row.set(o.d, v);
    }
    return v;
  }
  preys(d: Species, o: Creature) { return !!d.prey && (d.prey.includes(o.type) || d.prey.includes(o.d.f || 'wildlife')); }
  hungry(c: Creature) { return this.t > c.fedAt + (c.d.sated || 300); }
  private power(c: Creature) { const d = c.d, m = d.dmg || [1, 2]; return Math.max(1, c.hp) * (m[0] + m[1]) / 2 / Math.max(.8, (d.tele || .6) + (d.rec || 1.2)); }
  /* a wild creature that is a fair quarry for another (not a pet, a summon or a practice drill, alive, in the world) */
  wild(nid: number): Creature | null { const o = this.byNid.get(nid); return o && !o.dead && !o.pet && !o.practice ? o : null; }
  /* whoever a creature is after or running from: a character (or a pet, as the host gives it), or a wild creature */
  private quarry(nid: number): PlayerView | null { const p = this.host.playerByNid(nid); if (p) return p; const o = this.wild(nid); if (o) return o as unknown as PlayerView; return this.host.folkView ? this.host.folkView(this.realmId, nid) : null; }   // MP-04-01c: Tobin or Hale
  /* may a creature on a trip hunt? only a pack at its hunting ground or within 30 m of it (patrols.js patMayHunt) */
  private mayHunt(c: Creature) {
    const tr = c.trip; if (!tr) return true; const L = tr.leader; if (!tr.ground) return false;
    return tr.phase === 'wait' || (tr.phase === 'out' && Math.hypot(L.s.x - tr.ground.x, L.s.y - tr.ground.y) < 30);
  }
  /* no character in sight to deal with: what of the creatures around? Run from a predator (or, timid, from anything strange that
     comes too close), go for an enemy, or hunt prey when hungry; the best of those, if it beats carrying on (ecoThink's scores) */
  private thinkWild(c: Creature, sense: { sight: number; hear: number; nightVision: number }, ctx: { dark: number; activity: string; alert: boolean }, rng: { sight: number; hear: number }, reach: number, act: string) {
    const d = c.d; if (c.practice || c.lured || c.state === 'flee') return;
    const on = c.state === 'stalk' ? this.wild(c.target) : null; if (c.state === 'stalk' && !on) return;   // after a character: that stays its business
    const base = c.anchor || c.home, pursuit = d.pur || d.leash;
    if (c.state === 'return' && Math.hypot(c.s.x - base.x, c.s.y - base.y) > pursuit * .9) return;   // walking home from a long chase: not turning back at once (v0.43.1)
    const hungry = this.hungry(c), cour = d.cour ?? .7, mine = this.power(c); let kin = 1;
    let best: { o: Creature; kind: 'flee' | 'attack' | 'hunt'; score: number } | null = null;
    const offer = (o: Creature, kind: 'flee' | 'attack' | 'hunt', score: number) => { if (!best || score > best.score) best = { o, kind, score }; };
    this.host.creaturesNear(this.realmId, c.s.x, c.s.y, reach, o => {
      if (o === c || o.dead || o.pet || o.practice || o.aloft) return; if (o.type === c.type) { kin++; return; }
      if (!this.ties(c, o)) return;   // nothing between these two kinds: no need to look
      const dd = Math.hypot(o.s.x - c.s.x, o.s.y - c.s.y);
      const sensed = this.SIM.detect(sense, ctx, dd, { los: dd <= rng.sight && this.los(c.s.x, c.s.y, o.s.x, o.s.y), moving: o.speed > 1.2, noisy: this.t - o.lastHurt < 3 || (this.preys(d, o) && hungry), hidden: o.hidden });   // MP-04-04c: one lying hidden is harder to sense
      if (!sensed) return;
      const near = 1 - Math.min(1, dd / (rng.sight + 1)), hunted = this.preys(o.d, c), fo = o.d.f || 'wildlife', f = d.f || 'wildlife';
      if (hunted || (d.temper === 'timid' && dd < (d.flight || 6) && (this.factions.hostile(f, fo) || fo !== f))) offer(o, 'flee', (1 - cour) * (.7 + .4 * (1 - dd / ((d.flight || 6) + rng.sight))));
      if (this.enemy(c, o) && !(d.temper === 'territorial' && dd > d.aggro * (act === 'sleep' ? .5 : 1))) {
        const brave = !d.flee || this.power(o) / mine / kin * (1 - cour) < 1.2 || cour >= .95;   // one with a retreat rule does not pick a fight it cannot win
        if (brave) offer(o, 'attack', .35 + (d.agg ?? .5) * (.5 + .5 * near)); else offer(o, 'flee', .5 + (1 - cour) * .5);
      }
      if (this.preys(d, o) && hungry && act !== 'sleep' && this.mayHunt(c) && Math.hypot(o.s.x - base.x, o.s.y - base.y) < pursuit * 1.2) offer(o, 'hunt', .3 + .45 * near * (act === 'active' ? 1 : .6));
    });
    const pick = best as { o: Creature; kind: 'flee' | 'attack' | 'hunt'; score: number } | null;
    if (!pick || pick.score <= .2) return;   // carrying on scores .2
    const o = pick.o;
    if (pick.kind === 'flee' && (c.cornerUntil || 0) > this.t) return;   // 2026-12-18 (game.js ecoApply): out of a corner, it walks out before it bolts again
    if (pick.kind === 'flee') { c.fleeT0 = this.t; c.fleeUntil = this.t + 5 + this.prng() * 3; c.state = 'flee'; c.threat = o.nid; c.target = 0; c.why = (this.preys(o.d, c) ? 'hunted by ' : 'startled by ') + o.d.n; this.callPack(c, null); return; }
    if (on) return;   // already after a creature: it keeps to it (ecoThink commits to a choice for a while)
    if (c.state !== 'stalk' && this.afield(c)) c.anchor = { x: c.s.x, y: c.s.y };   // out on a trip, it fights from where it stands (v0.53)
    c.state = 'stalk'; c.target = o.nid; c.why = pick.kind === 'hunt' ? 'hunting ' + o.d.n : (d.temper === 'territorial' ? 'defends its ground against ' : 'enemy: ') + o.d.n;
    if (pick.kind === 'hunt') this.stats.hunts++; else this.stats.mvm++;
    this.callPack(c, o as unknown as PlayerView);
  }
  /* a pack or herd acts together: followers take up their leader's quarry or flight (ecoIdle's leader rule) */
  private callPack(c: Creature, p: PlayerView | null) {
    const L = c.leader || c;
    this.host.creaturesNear(this.realmId, L.s.x, L.s.y, PACK_REACH, o => {   // a pack keeps together: its members are near their leader
      if (o === c || (o.leader !== L && o !== L)) return;
      if (p && o.state !== 'flee' && o.state !== 'tele' && o.state !== 'rec') { o.state = 'stalk'; o.target = p.nid; o.why = 'with its pack'; }
      else if (!p && c.state === 'flee' && o.state === 'idle' && !((o.cornerUntil || 0) > this.t)) { o.state = 'flee'; o.threat = c.threat; o.fleeT0 = this.t; o.fleeUntil = this.t + 5 + this.rng() * 3; o.why = 'its herd bolted'; }
    });
  }

  /* ---------- 2026-12-24: a coward fetches help (shared/movement.js FETCH; game.js aiMon 'flee', src/ecology.js ecoFetch) ---------- */
  private unrally(c: Creature) { if (this.runners.size) this.runners.delete(c); if (this.rallies.size) this.rallies.delete(c); }
  /* does it count its pursuit from where it takes up a fight, not from home? on a trip, or fetched to one (once: it is not led on and on) */
  private afield(c: Creature) { return !!c.trip || (this.rallies.size > 0 && !c.anchor && this.rallies.has(c)); }
  /* may it be fetched: one of its kind at rest at home, minding nothing */
  private idler(o: Creature) { return !o.dead && !o.pet && !o.summon && !o.practice && !o.passing && !o.gm && !o.hidden && !o.trip && !o.raid && !o.lured && o.state === 'idle' && !this.calm(o) && !this.rallies.has(o) && MV.fetchRange(o.type, o.home.x, o.home.y) > 0; }
  /* badly hurt by a character (or its pet) and just turned to flee: is there help to run to? */
  private runForHelp(c: Creature, from: PlayerView) {
    const r = MV.fetchRange(c.type, c.home.x, c.home.y); if (!r || c.pet || c.summon || c.practice || c.passing || c.gm || c.trip || c.raid || this.rallies.has(c) || this.t - (this.ranAt.get(c) ?? -1e9) < MV.FETCH.rest) return;
    const b = from as unknown as Creature, foe = b.pet ? (this.host.petOwner ? this.host.petOwner(b) : null) : b.kind === 'creature' ? null : this.host.playerByNid(from.nid);
    if (!foe || (this.host.greenhand && this.host.greenhand(foe))) return;
    let to: Creature | null = null, bd = Infinity;
    this.host.creaturesNear(this.realmId, c.s.x, c.s.y, r, o => {
      if (o === c || o.type !== c.type || !this.idler(o)) return; const dd = Math.hypot(o.s.x - c.s.x, o.s.y - c.s.y);
      if (dd < bd && MV.fetchOpen(c.s.x, c.s.y, o.s.x, o.s.y, from.s.x, from.s.y)) { to = o; bd = dd; } });
    if (!to) return;
    this.ranAt.set(c, this.t); this.runners.set(c, { to, foe: foe.nid, x: c.s.x, y: c.s.y, until: this.t + MV.FETCH.run }); c.chaseNav = undefined; c.why = 'running for help'; this.stats.fetching++;
    this.host.event(this.realmId, c.s.x, c.s.y, { k: 'cry', a: c.nid, say: MV.FETCH.cry[c.type] });
  }
  /* a step of that run; false: no help to be had any more, it just runs */
  private runStep(c: Creature): boolean {
    const F = this.runners.get(c); if (!F) return false; const o = F.to, p = this.host.playerByNid(F.foe);
    if (this.t > F.until || !p || p.ghost || !this.creatures.has(o) || !this.idler(o)) { this.runners.delete(c); c.chaseNav = undefined; return false; }
    if (Math.hypot(o.s.x - c.s.x, o.s.y - c.s.y) <= MV.FETCH.near && this.los(c.s.x, c.s.y, o.s.x, o.s.y)) {
      this.runners.delete(c); c.chaseNav = undefined; let n = 0;
      const send = (h: Creature) => { this.rallies.set(h, { x: F.x, y: F.y, until: this.t + MV.FETCH.come, there: false }); h.seenAt = this.t; h.feed = undefined; h.petNav = undefined; h.why = 'fetched by ' + c.d.n; n++; };
      send(o); this.host.creaturesNear(this.realmId, o.s.x, o.s.y, MV.FETCH.call, h => { if (n < MV.FETCH.max && h !== c && h.type === c.type && this.idler(h)) send(h); });
      this.stats.fetched++; this.stats.rallied += n; c.state = 'return'; c.threat = 0; c.act = 'returning'; c.why = 'fetched help'; return true;
    }
    if (this.chaseTo(c, o.s.x, o.s.y, c.d.speed * .85) < 0) { this.runners.delete(c); c.chaseNav = undefined; return false; }   // no way there
    c.act = 'running for help'; return true;
  }
  /* one that was fetched, with nobody in sight yet: to the place, a look round, and home */
  private rally(c: Creature): boolean {
    const Y = this.rallies.get(c); if (!Y) return false;
    if (this.t > Y.until) { this.rallies.delete(c); c.anchor = null; c.retNav = undefined; c.state = 'return'; c.why = 'found nobody'; return true; }
    if (!Y.there) { if (Math.hypot(Y.x - c.s.x, Y.y - c.s.y) > 1.5) { this.followTo(c, Y.x, Y.y, c.d.speed * .9); c.act = 'coming to help'; return true; } Y.there = true; Y.until = Math.min(Y.until, this.t + MV.FETCH.look); }
    c.act = 'looking round'; return true;
  }

  private act(c: Creature, period: string) {
    if (c.provoked && this.t > c.provoked) {   // MP-05-08c (game.js aiMon): the song wears off, both at once (even mid-blow); a creature it would not fight anyway is let be
      c.provoked = 0; const o = this.wild(c.target); if (o && !this.enemy(c, o)) { c.state = 'return'; c.target = 0; c.why = 'the song wore off'; }
    }
    const d = c.d, base = c.anchor || c.home, homeD = Math.hypot(c.s.x - base.x, c.s.y - base.y);   // MP-04-04b: out on a trip, measured from where it took up the fight
    if (d.breath && (c.state === 'stalk' || c.state === 'tele' || c.state === 'rec')) { if (this.t - c.fightAt > 2) c.r2At = Math.max(c.r2At, this.t + DR.BREATH.first); c.fightAt = this.t; }
    switch (c.state) {
      case 'stalk': {
        if (this.calm(c)) { c.state = 'idle'; c.target = 0; c.why = 'calmed'; break; }   // MP-05-08c (game.js aiMon 'chase')
        const p = this.quarry(c.target), wild = this.wild(c.target);
        const pursuit = d.pur || d.leash;
        if (!p || p.ghost || p.hidden || homeD > pursuit || (!c.practice && this.prot(p.s.x, p.s.y))) { c.state = 'return'; c.target = 0; c.why = !p || p.hidden ? 'lost its quarry' : p.ghost ? 'its quarry died' : homeD > pursuit ? 'too far from home' : 'its quarry reached safe ground'; break; }
        const dd = Math.hypot(p.s.x - c.s.x, p.s.y - c.s.y), reach = d.reach || 1.2;
        const rt = !!(c.chaseNav && !c.chaseNav.clear && c.chaseNav.path), look = !wild || (this.ticks + c.nid) % THINK_TICKS === 0, seen = !look || this.los(c.s.x, c.s.y, p.s.x, p.s.y);   // going round a fence or a corner: a longer way, and a corner hides the quarry a moment
        if (seen && look && c.chaseNav) c.chaseNav.seenAt = this.t;
        if (!(dd < d.leash * (rt ? 1.5 : 1)) || (!seen && !(rt && this.t - (c.chaseNav?.seenAt ?? 0) < 3))) { c.state = 'return'; c.target = 0; c.chaseNav = undefined; c.why = 'lost sight'; break; }   // a creature after a creature looks as often as it thinks (MP-04-04b)
        if (d.ward && d.wardEvery && !(c.ward > 0) && this.t > c.wardAt) {   // aiMon: a boss's broken ward re-forms while it fights
          c.wardAt = this.t + d.wardEvery; c.ward = d.ward; this.host.event(this.realmId, c.s.x, c.s.y, { k: 'ward', a: c.nid, ward: c.ward });
        }
        if (d.ranged && d.keep && dd < d.keep - .5) { this.stepTo(c, p.s.x, p.s.y, d.speed, true); c.act = 'keeping its distance'; break; }
        const folk = !wild && !this.host.playerByNid(p.nid);   // MP-04-01c: the merchant or his guard: a blow, as at a creature
        const r2 = wild || folk ? undefined : d.ranged2;   // a boss's bolt and slam are for characters; against a creature, its blow
        if (r2 && dd > reach + .5 && dd <= r2.range && this.t > c.r2At) {   // aiMon: out of reach but within range, a boss winds up its bolt
          c.state = 'tele'; c.st = this.t; c.mode = 'r2'; c.aim = { x: p.s.x, y: p.s.y }; this.face(c, p.s.x, p.s.y); c.act = 'winding up a bolt';
          this.host.event(this.realmId, c.s.x, c.s.y, { k: 'tele', a: c.nid, t: p.nid, dur: r2.tele, mode: 'r2' }); break;
        }
        if (d.breath && !wild && !folk && seen && this.t >= c.r2At && dd <= DR.BREATH.len * .85) {   // a dragon draws breath: the cone is fixed now, and shown until it comes
          c.state = 'tele'; c.st = this.t; c.mode = 'breath'; this.face(c, p.s.x, p.s.y); c.act = 'drawing breath'; if (dd > .1) c.aim = { x: p.s.x, y: p.s.y }; else c.aim = { x: c.s.x + 1, y: c.s.y };
          this.host.event(this.realmId, c.s.x, c.s.y, { k: 'tele', a: c.nid, t: p.nid, dur: DR.BREATH.tele, mode: 'breath', x: +c.aim.x.toFixed(2), y: +c.aim.y.toFixed(2) }); break;
        }
        if (dd <= reach * .92) {   // aiMon: in reach and in sight, the wind-up starts (a boss with an area blow slams the ground)
          c.state = 'tele'; c.st = this.t; c.mode = d.aoe && !wild && !folk ? 'aoe' : 'melee'; c.aim = { x: p.s.x, y: p.s.y }; this.face(c, p.s.x, p.s.y); c.act = 'winding up';
          this.host.event(this.realmId, c.s.x, c.s.y, c.mode === 'aoe' ? { k: 'tele', a: c.nid, t: p.nid, dur: d.tele || .6, mode: 'aoe', r: d.aoe } : { k: 'tele', a: c.nid, t: p.nid, dur: d.tele || .6 }); break;
        }
        const L = c.leader;   // 2026-12-23 (shared/movement.js packFlank): a follower of a pack takes its own side of the quarry instead of filing in behind its leader; never against a Greenhand, another creature or the merchant, and only while its leader hunts the same quarry
        if (L && !wild && !folk && L.target === c.target && !L.dead && !(c.chaseNav && !c.chaseNav.clear)) {
          const g = MV.packFlank(p.s.x, p.s.y, L.s.x, L.s.y, c.s.x, c.s.y, MV.packSlot(c.nid), reach);
          if (g && this.foot(c, g[0], g[1]) && !(this.host.greenhand && this.host.greenhand(p))) { const x0 = c.s.x, y0 = c.s.y; this.stepTo(c, g[0], g[1], d.speed);
            if (Math.hypot(c.s.x - x0, c.s.y - y0) > d.speed * MOVE_SCALE * STEP * this.mul * .5) { this.stats.flanks++; c.act = 'chasing'; break; } }   // the way round is shut (a tree, a fence): straight on, as before
        }
        if (this.chaseTo(c, p.s.x, p.s.y, d.speed, !!wild) < 0) { c.state = 'return'; c.target = 0; c.chaseNav = undefined; c.why = 'no way to its quarry'; break; }
        c.act = 'chasing'; break;
      }
      case 'tele': {
        const p = this.quarry(c.target); if (p && c.mode !== 'aoe' && c.mode !== 'breath') this.face(c, p.s.x, p.s.y);
        if (p && c.mode === 'melee' && this.wild(c.target) && Math.hypot(p.s.x - c.s.x, p.s.y - c.s.y) > (d.reach || 1.2) * .6) { this.stepTo(c, p.s.x, p.s.y, d.speed * 1.25); this.face(c, p.s.x, p.s.y); }   // 2026-12-17 (game.js aiMon 'tele'): a pounce, a creature keeps after fleeing creature prey through its wind-up (prey that turns along a river no longer waits pinned for the blow)
        if (c.mode === 'r2' && d.ranged2) {   // the bolt flies to where it was aimed; it lands later (bolts) and hits only a target still there
          if (this.t - c.st < d.ranged2.tele) break;
          c.state = 'rec'; c.st = this.t; c.act = 'striking'; c.mode = 'melee'; c.r2At = this.t + BOLT_EVERY; this.stats.bolts++;
          const flight = Math.hypot(c.aim.x - c.s.x, c.aim.y - c.s.y) / BOLT_SPEED;
          this.bolts.push({ c, nid: c.target, x: c.aim.x, y: c.aim.y, at: this.t + flight });
          this.host.event(this.realmId, c.s.x, c.s.y, { k: 'bolt', a: c.nid, t: c.target, x: +c.aim.x.toFixed(2), y: +c.aim.y.toFixed(2), flight: +flight.toFixed(3) }); break;
        }
        if (c.mode === 'breath' && d.breath) {
          if (this.t - c.st < DR.BREATH.tele) break;
          c.state = 'rec'; c.st = this.t; c.act = 'breathing'; c.mode = 'melee'; c.r2At = this.t + DR.BREATH.every; this.breathe(c); break;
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
          if (p && !p.ghost && !p.hidden && Math.hypot(p.s.x - c.s.x, p.s.y - c.s.y) <= (d.reach || 1.2) + .35 && this.los(c.s.x, c.s.y, p.s.x, p.s.y)) {
            this.stats.strikes++; const o = this.wild(p.nid);
            if (o) { if (this.host.creatureBites) this.host.creatureBites(c, o); }   // MP-04-04b: a creature's blow at another
            else if (this.host.creatureHitsFolk && !this.host.playerByNid(p.nid) && this.host.folkView && this.host.folkView(this.realmId, p.nid)) this.host.creatureHitsFolk(c, p.nid);   // MP-04-01c: at the merchant or his guard
            else this.host.creatureStrikes(c, p.nid);
          }
          else this.host.event(this.realmId, c.s.x, c.s.y, { k: 'whiff', a: c.nid, t: c.target });
        }
        break;
      }
      case 'rec': {   // recovery: the species' recover time (a creature fights at its natural stamina, so the stamina term is 1)
        if (this.t - c.st >= (d.rec || 1.2)) { const p = this.quarry(c.target); c.state = p && !p.ghost && !p.hidden ? 'stalk' : 'return'; if (c.state === 'return') c.target = 0; }
        c.act = 'recovering'; break;
      }
      case 'flee': {
        if (this.runners.size && this.runStep(c)) break;   // 2026-12-24: for help, not just away
        const p = this.quarry(c.threat); const safe = (d.flight || 6) + 6;
        const dd = p ? Math.hypot(p.s.x - c.s.x, p.s.y - c.s.y) : Infinity;
        if (!p || (this.t > c.fleeUntil && dd > safe) || dd > safe * 1.8) { c.state = 'return'; c.threat = 0; c.why = 'safe again'; break; }
        const x0 = c.s.x, y0 = c.s.y;
        let fs = d.speed * (c.fleeDone ? .7 : .85);   // a badly wounded fighter limps, so a walking character catches it (game.js aiMon 'flee')
        if (d.temper === 'timid') {   // prey: one short burst under a character's run, then slower than a walk (shared/movement.js preyFlee, as the game)
          const since = this.t - c.fleeT0, fresh = !(c.preyTired > this.t); if (!fresh || since >= MV.PREY.burstT) c.preyTired = this.t + MV.PREY.rest;
          fs = MV.preyFlee(d.speed, since, fresh, c.hp < c.max * .5);
        }
        const ax = c.s.x - p.s.x, ay = c.s.y - p.s.y, al = Math.hypot(ax, ay);   // 2026-12-17 (game.js aiMon 'flee'): at a river or a wall it turns along it, or darts past out of a corner (shared/movement.js fleeWay)
        const w = al > .05 ? MV.fleeWay(ax / al, ay / al, (ox, oy) => this.foot(c, c.s.x + ox, c.s.y + oy), (c.fleeSideT || 0) > this.t ? c.fleeSide || 0 : 0) : null;
        if (w && w[2]) { c.fleeSide = w[2]; c.fleeSideT = this.t + MV.FLEE.hold; }
        if (w) this.stepTo(c, c.s.x - w[0] * 10, c.s.y - w[1] * 10, fs, true); else this.stepTo(c, p.s.x, p.s.y, fs, true);
        if (Math.hypot(c.s.x - x0, c.s.y - y0) < .01) this.stepTo(c, c.home.x, c.home.y, Math.min(d.speed, fs * 1.1));     // cornered: break for home
        if (!this.immobile(c) && MV.fleeStuck(c, c.s.x, c.s.y, this.t)) {   // 2026-12-18 (game.js aiMon 'flee'): a flight that has got nowhere in 1.5 s (a cove, a dead end) is given up; it walks home on a routed path and ignores that fright a few seconds
          c.state = 'return'; c.threat = 0; c.fleeProg = null; c.cornerUntil = this.t + MV.FLEE.calm; c.why = 'cornered: making its way out'; this.stats.cornered++;
          c.retNav = { path: null, wi: 1, planAt: 0, route: true, prog: null, stuck: 0, gx: base.x, gy: base.y }; break; }
        c.act = 'fleeing'; break;
      }
      case 'return': {   // home, or (MP-04-04b) back to where it left its trip or its meal
        if (homeD < 1.2 && c.anchor && !c.trip && this.rallies.size && this.rallies.delete(c)) { c.anchor = null; c.retNav = undefined; break; }   // 2026-12-24: fetched to a fight that is over: now home
        if (homeD < 1.2) { if (this.rallies.size) this.rallies.delete(c); c.retNav = undefined; c.state = 'idle'; c.act = 'idle'; c.why = ''; c.fleeDone = false; if (!c.trip) c.anchor = null; if (!c.anchor && this.t - c.lastHurt > 8) { c.hp = c.max; c.ward = c.d.ward || 0; }
          if (!c.trip && !c.pet && d.hideChance && this.hrng() < d.hideChance) this.conceal(c);   // MP-04-04c (game.js aiMon 'return'): home again, it may hide
          break; }
        this.returnTo(c, base.x, base.y, homeD, d.speed); c.act = 'returning'; break;
      }
      default: if (!(c.raid && this.host.raidIdle && this.host.raidIdle(c))) this.idle(c, period);   // MP-04-01c: a raider at rest goes where the raid sends it
    }
  }
  /* ecoIdle: follow the leader, sleep, or roam the territory by activity hours */
  private idle(c: Creature, period: string) {
    const d = c.d, act = this.activity(c, period); const L = c.leader;
    if (this.rallies.size && !c.trip && this.rally(c)) return;   // 2026-12-24: fetched by a wounded one of its kind
    if (c.hidden && !c.trip) { c.act = 'hiding'; return; }   // MP-04-04c (game.js aiMon 'idle'): one lying hidden at home keeps still
    if (c.feed) { if (this.t > c.feed.until) c.feed = undefined; else { if (Math.hypot(c.feed.x - c.s.x, c.feed.y - c.s.y) > .9) this.stepTo(c, c.feed.x, c.feed.y, d.speed * .4); c.act = 'feeding'; return; } }   // MP-04-04b: at its kill
    if (c.trip && c.trip.leader === c) { if (this.seen(c)) this.tripStep(c, period); else c.act = c.trip.kind + ' (on its way)'; return; }   // out of sight the trip hops (tripAdvance)   // MP-04-04b: a trip's leader walks its route; the rest follow it
    if (L && this.creatures.has(L)) {
      const ox = ((c.nid % 3) - 1) * 1.6, oy = 1.4 + (c.nid % 2) * .8, gx = L.s.x + ox, gy = L.s.y + oy, dd = Math.hypot(gx - c.s.x, gy - c.s.y);
      if (dd > 5) this.followTo(c, gx, gy, d.speed * .75); else if (dd > 1.2) this.stepTo(c, gx, gy, d.speed * (c.trip ? TRIP_PACE + .1 : .4)); c.act = 'following'; return;   // stage 6: fallen behind its leader (round a fence), it finds its way; on a trip it keeps up with a leader walking at TRIP_PACE (at .4 it hung 5 m back, closing only while the leader slid at a fence)
    }
    if (act === 'sleep') { c.act = 'asleep'; return; }
    const rad = (c.near || d.terr || 12) * (act === 'active' ? 1 : .3) * (d.night && act === 'active' ? 1.6 : 1);
    if (!c.wt || this.t > c.wt || c.wStuck > 2) {
      c.wt = this.t + (act === 'active' ? 4 + this.rng() * 8 : 9 + this.rng() * 12); c.wStuck = 0;
      let ok = false;
      for (let k = 0; k < 6 && !ok; k++) { const x = c.home.x + (this.rng() - .5) * 2 * rad, y = c.home.y + (this.rng() - .5) * 2 * rad; if (this.stand(x, y)) { c.wx = x; c.wy = y; ok = true; } }
      if (!ok) { c.wx = c.s.x; c.wy = c.s.y; }
    }
    const dd = Math.hypot(c.wx - c.s.x, c.wy - c.s.y);
    if (dd > .4) { const x0 = c.s.x, y0 = c.s.y; this.stepTo(c, c.wx, c.wy, d.speed * (act === 'active' ? .35 : .22)); if (Math.hypot(c.s.x - x0, c.s.y - y0) < .002) c.wStuck += STEP * this.mul; c.act = act === 'active' ? 'roaming' : 'resting'; }
    else c.act = act === 'active' ? 'idle' : 'resting';
  }

  /* ---------- MP-04-04b: camp trips (src/ecology.js ecoCampTick, src/patrols.js patPlan / patSortieStep / patHome) ----------
     Once a second each camp may send members out: orc and lizardman patrols down the nearest road and back, the Barrows dead
     walking the road at night (back at dawn), bandits lying in wait by the road, wolf packs to the prey spawners they hunt at
     (SIM.huntGrounds), or the old short sortie down the trail when no road is near. A camp that raids (Brigand's Rest) sends none.
     Near a character the leader walks its route step by step and the rest follow it; far from everyone the trip goes on as well,
     waypoint to waypoint at the same pace, and whatever it meets on the way is fought out at once (settleFight). */
  private campTick(period: string) {
    const night = isNight(period), byCamp = new Map<string, Creature[]>();
    for (const c of this.creatures) {
      const cp = c.sp.cp; if (!cp || c.pet || c.practice || c.dead || c.trip || c.lured || c.state !== 'idle' || (c.held && c.held > this.t) || this.calm(c)) continue;
      let l = byCamp.get(cp.id); if (!l) byCamp.set(cp.id, l = []); l.push(c);
    }
    for (const [id, cp] of this.camps) {
      const tr = this.trips.get(id); if (tr) { if (!this.creatures.has(tr.leader)) this.endTrip(tr, 'fallen'); else continue; }
      if (cp.def.raids || this.t < (this.sortieAt.get(id) ?? Infinity)) continue;   // a raiding camp sends raids, not scouts (ambush.js)
      this.sortieAt.set(id, this.t + 200);
      let mem = byCamp.get(id) || [];
      if (!mem.length) { this.sortieAt.set(id, this.t + 30); continue; }
      const lead = mem.find(o => o.d.sortie); if (lead && lead !== mem[0]) mem = mem.filter(o => o.type === lead.type);   // a mixed camp sends the kind that travels
      const d0 = mem[0].d, so = d0.sortie || (d0.social === 'pack' ? HUNT_TRIP : null); if (!so) continue;
      this.sortieAt.set(id, this.t + so.every[0] + this.prng() * (so.every[1] - so.every[0]));
      if (so.kind === 'hunt' && this.activity(mem[0], period) !== 'active') continue;
      this.planTrip(cp, so, mem[0], mem.slice(0, so.size), night);
    }
    for (const tr of this.trips.values()) if (!this.seen(tr.leader)) this.tripAdvance(tr, SPAWN_EVERY * STEP, night);
  }
  /* the route for one trip (patPlan): a road route (a coin toss for the direction), the short sortie, or a hunting ground */
  private planTrip(cp: Camp, so: NonNullable<Species['sortie']>, L: Creature, grp: Creature[], night: boolean) {
    const def = cp.def; let pts: { x: number; y: number }[] | null = null, kind = so.kind, wait = so.wait || 10, ground: { x: number; y: number } | null = null;
    if (so.night && !night) return;   // the dead walk only at night
    if (so.kind === 'hunt') {
      const g = this.huntGround(cp, L);
      if (g) { pts = [g]; ground = g; wait = so.wait || 45; }
      else for (let k = 0; k < 8 && !pts; k++) {   // no hunting ground: a short hunt 30 to 60 m from the den (ecoCampTick)
        const a = this.prng() * 6.283, r = 30 + this.prng() * 30, x = def.x + Math.cos(a) * r, y = def.y + Math.sin(a) * r;
        if (this.stand(x, y) && !this.prot(x, y)) pts = [{ x, y }];
      }
      if (!pts) return;
    } else {
      const rk = so.kind === 'scout' ? (def.trips && def.trips.lurk ? 'lurk' : 'scout') : so.kind, td = def.trips && def.trips[rk]; if (!td) return;
      if (td.routes.length) { const r = td.routes[td.routes.length > 1 && this.prng() < .5 ? 1 : 0]; pts = r.map(([x, y]) => ({ x, y })); kind = rk; wait = td.wait; }
      else if (td.short && so.kind !== 'haunt') { pts = [{ x: td.short[0], y: td.short[1] }]; wait = td.shortWait; }
      else return;   // no road for the dead: they stay by their graves
    }
    const tr: Trip = { camp: cp.id, kind, leader: L, was: new Map(), pts, back: [], i: 0, phase: 'out', until: 0, legAt: this.t, wait, ground, walk: 0 };
    for (const o of grp) { tr.was.set(o, o.leader && this.creatures.has(o.leader) ? o.leader : null); o.trip = tr; this.unrally(o); o.anchor = null; if (o !== L) o.leader = L; }
    L.leader = null; L.led = true; this.trips.set(cp.id, tr); this.stats.trips++;
    const k = kind as string; if (k === 'patrol') this.stats.patrols++; else if (k === 'haunt') this.stats.haunts++; else if (k === 'lurk') this.stats.lurks++; else if (k === 'hunt') this.stats.huntTrips++; else this.stats.scouts++;
  }
  /* a den's hunting grounds (patGround): worked out once from the prey spawners 60 to 160 m away; one picked by the prey alive now */
  private huntGround(cp: Camp, L: Creature): { x: number; y: number } | null {
    const prey = L.d.prey || []; let g = this.grounds.get(cp.id);
    if (!g) {
      const sp = this.spawners.filter(s => !s.camp && prey.includes(s.type)).map(s => ({ x: s.x, y: s.y, n: s.n, type: s.type, key: s.key }));
      const hg = this.SIM.huntGrounds({ x: cp.def.x, y: cp.def.y }, sp, prey, this.SIM.PATROL_CFG);
      g = hg.map(o => ({ x: o.x, y: o.y, n: o.n, key: (sp.find(s => s.x === o.x && s.y === o.y) || { key: '' }).key })); this.grounds.set(cp.id, g);
    }
    if (!g.length) return null;
    const live = g.map(o => Object.assign({}, o, { n: (this.spawners.find(s => s.key === o.key) || { n: 0 }).n })), pick = this.SIM.pickGround(live, this.prng());
    if (!pick) return null;
    for (let k = 0; k < 6; k++) { const x = pick.x + (this.prng() - .5) * 12, y = pick.y + (this.prng() - .5) * 12; if (this.stand(x, y) && !this.prot(x, y)) return { x, y }; }
    return null;
  }
  private tripWaitAct(tr: Trip) { return tr.kind === 'hunt' ? 'on the hunting ground' : tr.kind === 'haunt' ? 'haunting the road' : tr.kind === 'lurk' ? 'lying in wait by the road' : tr.kind === 'scout' ? 'watching the road' : 'looking around'; }
  private tripBack(tr: Trip) { const from = tr.phase === 'wait' ? tr.pts.length - 1 : tr.i; tr.back = tr.pts.slice(0, Math.max(0, from)).reverse(); tr.phase = 'back'; tr.i = 0; tr.legAt = this.t; tr.walk = 0; this.tripHide(tr, false); }
  /* MP-04-04c (src/patrols.js patSortieStep / patBack, ecology.js ecoSortieStep): bandits lying in wait by the road (and a short
     sortie of a kind that hides) hide while they wait; walking back, or the trip ending, brings them all out */
  private tripHide(tr: Trip, on: boolean) {
    for (const o of tr.was.keys()) if (o.trip === tr && this.creatures.has(o) && o.hidden !== on) { if (on) this.conceal(o); else this.reveal(o); }
  }
  /* ---------- MP-04-04c: hidden creatures (game.js m.hidden, aiMon's ambush) ---------- */
  /* MP-05-08b (game.js snoopUse / TASKS.steal): a character caught at its pack. It comes out of hiding and goes for the character, who
     may be a Greenhand (a theft wakes it, as a blow does: held() lets it) */
  provoked(c: Creature, nid: number, why: string) {
    if (c.dead || c.pet) return; (c.ghStruck || (c.ghStruck = new Map())).set(nid, this.t); if (this.host.spareOver) this.host.spareOver(nid); this.reveal(c);
    c.state = 'stalk'; c.target = nid; c.why = why; c.seenAt = this.t;
  }
  conceal(c: Creature) { if (c.hidden || c.dead || c.pet) return; c.hidden = true; c.shout = undefined; this.stats.hid++; }
  /* out of hiding: everyone in view is shown it at the next tick. Returns whether it was hidden. */
  reveal(c: Creature) { if (!c.hidden) return false; c.hidden = false; this.stats.unhid++; return true; }
  /* the word an ambusher called, while it is still news (the population's clock) */
  shoutOf(c: Creature) { return c.shout && c.shout.until > this.t ? c.shout.text : undefined; }
  /* game.js aiMon: a hidden creature with an enemy character (not a ghost, not hidden) within AMBUSH_RANGE springs out at the
     nearest, shouting, and winds its blow up at once; out on a trip, the whole party comes out with it (ecoSortieEnd) */
  private ambush(c: Creature): boolean {
    const d = c.d; if (c.state === 'tele' || c.state === 'rec' || c.practice || c.summon || !this.enemyOfPlayers(d)) return false;
    let best: PlayerView | null = null, bd = AMBUSH_RANGE;
    this.host.playersNear(this.realmId, c.s.x, c.s.y, AMBUSH_RANGE, p => { if (p.ghost || p.hidden || this.held(c, p)) return; const dd = Math.hypot(p.s.x - c.s.x, p.s.y - c.s.y); if (dd < bd) { bd = dd; best = p; } });
    const p = best as PlayerView | null; if (!p) return false;
    this.reveal(c); c.shout = { text: 'Ambush!', until: this.t + SHOUT_FOR }; this.stats.ambushes++;
    if (c.trip) { if (c.state !== 'stalk') c.anchor = { x: c.s.x, y: c.s.y }; this.tripHide(c.trip, false); }   // out on a trip, it fights from where it lay
    c.state = 'tele'; c.st = this.t; c.mode = 'melee'; c.target = p.nid; c.aim = { x: p.s.x, y: p.s.y }; this.face(c, p.s.x, p.s.y); c.act = 'springing an ambush'; c.why = 'ambush'; c.seenAt = this.t;
    this.host.event(this.realmId, c.s.x, c.s.y, { k: 'tele', a: c.nid, t: p.nid, dur: d.tele || .6 });
    return true;
  }
  /* where the trip's leader is headed now: a waypoint, home, or nowhere (waiting); moves the phase on as legs run out */
  private tripGoal(tr: Trip, night: boolean): { x: number; y: number } | null {
    const L = tr.leader, cfg = this.SIM.PATROL_CFG;
    if (tr.kind === 'haunt' && !night && (tr.phase === 'out' || tr.phase === 'wait')) this.tripBack(tr);   // dawn: the dead turn for their graves
    if (tr.phase === 'wait') { if (this.t > tr.until) this.tripBack(tr); else return null; }
    if (tr.phase === 'out' || tr.phase === 'back') {
      const list = tr.phase === 'out' ? tr.pts : tr.back, g = list[tr.i];
      if (!g) { if (tr.phase === 'out') { tr.phase = 'wait'; tr.until = this.t + tr.wait; if (tr.kind === 'lurk' || (tr.kind === 'scout' && L.d.hideChance)) this.tripHide(tr, true); return null; } tr.phase = 'home'; tr.legAt = this.t; tr.walk = 0; }
      else if (this.t - tr.legAt > cfg.legTime) { tr.i++; tr.legAt = this.t; tr.walk = 0; this.stats.tripSkips++; return this.tripGoal(tr, night); }   // a waypoint it cannot reach never strands the patrol
      else return g;
    }
    if (Math.hypot(L.s.x - L.home.x, L.s.y - L.home.y) < 3 || this.t - tr.legAt > cfg.legTime * 2) { this.endTrip(tr, 'home'); return null; }
    return L.home;
  }
  /* near a character: the leader walks the route (patSortieStep) */
  private tripStep(c: Creature, period: string) {
    const tr = c.trip!, g = this.tripGoal(tr, isNight(period));
    if (!c.trip) { c.act = 'idle'; return; }   // home: the trip is over
    if (!g) { c.act = this.tripWaitAct(tr); return; }
    if (Math.hypot(g.x - c.s.x, g.y - c.s.y) < 3) { if (tr.phase !== 'home') { tr.i++; tr.legAt = this.t; } return; }
    this.followTo(c, g.x, g.y, c.d.speed * TRIP_PACE); c.anchor = { x: c.s.x, y: c.s.y };   // 2026-12-17 (stage 6): round a fence, not slid along it until the leg's time runs out
    c.act = tr.kind + (tr.phase === 'out' ? ' (out)' : ' (home)');
  }
  /* far from everyone: the trip goes on at the same pace, waypoint to waypoint, its members beside their leader */
  private tripAdvance(tr: Trip, dt: number, night: boolean) {
    const L = tr.leader; if (L.dead || !this.creatures.has(L)) return;
    if (L.state === 'return' && L.anchor) { this.put(L, L.anchor.x, L.anchor.y); L.state = 'idle'; }   // it walked back to its trip
    if (L.feed && this.t > L.feed.until) L.feed = undefined;
    for (const o of tr.was.keys()) if (o !== L && o.trip === tr && o.state === 'return' && !this.seen(o)) o.state = 'idle';   // the others walked back to it
    if (L.state !== 'idle' || L.feed) return;   // in a fight, or at a kill: the trip waits (a fight far away is settled by encTick)
    if (tr.kind === 'hunt' && tr.phase === 'wait' && this.hungry(L)) this.meet(tr, true);
    const g = this.tripGoal(tr, night); if (!L.trip || !g) return;
    tr.walk += dt * L.d.speed * TRIP_PACE * MOVE_SCALE;
    const dd = Math.hypot(g.x - L.s.x, g.y - L.s.y); if (tr.walk < dd) return;
    tr.walk -= dd; if (!this.put(L, g.x, g.y)) tr.walk = 0; L.anchor = { x: L.s.x, y: L.s.y };
    for (const o of tr.was.keys()) if (o !== L && this.creatures.has(o) && o.state === 'idle' && !this.seen(o)) {
      const x = L.s.x + ((o.nid % 3) - 1) * 1.6, y = L.s.y + 1.4 + (o.nid % 2) * .8; if (!this.put(o, x, y)) this.put(o, L.s.x, L.s.y);
    }
    if (tr.phase !== 'home') { tr.i++; tr.legAt = this.t; }
    if (L.trip) this.meet(tr, false);
  }
  /* a creature set down somewhere out of everyone's sight (false: it cannot stand there) */
  private put(c: Creature, x: number, y: number) { if (!this.stand(x, y)) return false; c.s.x = x; c.s.y = y; c.speed = 0; this.host.place(c); return true; }
  /* a trip ends (ecoSortieEnd): home, its leader fell or left; the members are their own again (their packs as before). One left
     far from home walks back (and, with nobody near, is simply home after a while: settle) */
  private endTrip(tr: Trip, why: 'home' | 'fallen' | 'gone') {
    if (this.trips.get(tr.camp) === tr) this.trips.delete(tr.camp);
    if (why === 'home') this.stats.tripsHome++; else if (why === 'fallen') this.stats.tripsFallen++;
    for (const [o, was] of tr.was) {
      if (o.trip !== tr) continue; o.trip = undefined; o.leader = was && this.creatures.has(was) ? was : null; this.reveal(o);   // MP-04-04c: ecoSortieEnd, nobody stays hidden
      o.anchor = o.state === 'idle' || o.state === 'return' ? null : { x: o.s.x, y: o.s.y };
      if (o.state === 'idle' && Math.hypot(o.s.x - o.home.x, o.s.y - o.home.y) > FAR_FROM_HOME) { o.state = 'return'; o.why = 'back from a trip'; }
    }
  }
  /* what the trip meets far from everyone (patrols.js: a patrol fights whatever hostile it meets; a pack at its ground hunts):
     the nearest enemy of either side, or (hunting) the nearest prey, within the leader's sight; the fight is settled at once */
  private meet(tr: Trip, hunting: boolean) {
    const L = tr.leader, d = L.d, R = hunting ? 20 : Math.max(8, d.aggro); let foe: Creature | null = null, fd = Infinity;
    this.host.creaturesNear(this.realmId, L.s.x, L.s.y, R, o => {
      if (o.trip === tr || o.dead || o.pet || o.practice || this.seen(o) || o.trip || (o.state !== 'idle' && o.state !== 'return')) return;
      if (!(hunting ? this.preys(d, o) : this.enemy(L, o) || this.enemy(o, L))) return;
      const dd = Math.hypot(o.s.x - L.s.x, o.s.y - L.s.y); if (dd < fd) { fd = dd; foe = o; }
    });
    const f = foe as Creature | null; if (!f) return;
    const cfgR = this.SIM.PATROL_CFG.encGroup, side = new Map<Creature, 'a' | 'b'>();
    for (const o of tr.was.keys()) if (o.trip === tr && this.creatures.has(o) && !this.seen(o) && Math.hypot(o.s.x - L.s.x, o.s.y - L.s.y) < cfgR) { side.set(o, 'a'); o.target = f.nid; o.state = 'stalk'; o.anchor = { x: o.s.x, y: o.s.y }; }
    side.set(f, 'b'); f.target = L.nid; f.state = f.d.temper === 'timid' ? 'flee' : 'stalk'; if (f.state === 'flee') { f.threat = L.nid; f.target = 0; }
    if (f.d.temper !== 'timid') this.host.creaturesNear(this.realmId, f.s.x, f.s.y, Math.min(cfgR, f.d.call || 0), o => {   // its kin answer the call (ecoCall)
      if (side.has(o) || o.dead || o.pet || o.practice || o.trip || this.seen(o) || o.state !== 'idle') return;
      if (o.type === f.type || (o.sp.cp && o.sp.cp === f.sp.cp)) { side.set(o, 'b'); o.target = L.nid; o.state = 'stalk'; }
    });
    if (hunting) this.stats.hunts++; else this.stats.mvm++;
    this.settleFight(side, L);
  }

  /* ---------- MP-04-04b: fights between creatures far from everyone, settled at once (src/patrols.js patEncTick / patSettle) ----------
     A fight between creatures only, nobody near any of them, is fought out by SIM.resolveEncounter from the creatures' own
     numbers (accuracy, defence, damage, pace, armour, retreat rule) instead of being stepped off screen. The dead die once (remains,
     a loot roll, camp and spawner counts, a predator feeds); the rest keep the health they had left and walk back; in a draw the side
     worse off breaks away. A fight with a character, a pet, a summon or a practice drill in it, near it or on its side is never
     settled this way, nor a three-way brawl. */
  private encTick() {
    const cfg = this.SIM.PATROL_CFG, seen = new Set<Creature>(); let n = 0;
    for (const c of this.creatures) {
      if (n >= cfg.encMax) break;
      if (seen.has(c) || c.dead || c.pet || c.practice || this.seen(c) || this.t - (c.settledAt ?? -99) < 15) continue;
      if (!((c.state === 'stalk' || c.state === 'tele' || c.state === 'rec') && this.wild(c.target))) continue;
      const g = this.gather(c); if (!g) { seen.add(c); continue; }
      for (const o of g.keys()) seen.add(o);
      this.settleFight(g, c); n++;
    }
  }
  /* everyone in the fight (patGather): who strikes whom and who runs from whom, within cfg.encGroup of the first; null if it is
     not ours to settle */
  private gather(m: Creature): Map<Creature, 'a' | 'b'> | null {
    const R2 = this.SIM.PATROL_CFG.encGroup, side = new Map<Creature, 'a' | 'b'>([[m, 'a']]), q = [m], opp = (s: 'a' | 'b') => s === 'a' ? 'b' : 'a';
    const near: Creature[] = []; let pet = false;
    this.host.creaturesNear(this.realmId, m.s.x, m.s.y, R2 + 15, o => { if (o.pet || o.practice) pet = true; else if (!o.dead) near.push(o); });
    if (pet) return null;   // a pet or a summon is about: not ours
    while (q.length) {
      const x = q.shift()!, sx = side.get(x)!, link: number[] = [];
      if (x.target) link.push(x.target); if (x.threat && x.state === 'flee') link.push(x.threat);
      for (const o of near) if (o.target === x.nid || (o.threat === x.nid && o.state === 'flee')) link.push(o.nid);
      for (const nid of link) {
        const y = this.wild(nid); if (!y) return null;   // a character (or a pet) has a hand in it
        if (Math.hypot(y.s.x - m.s.x, y.s.y - m.s.y) > R2) continue;
        if (!side.has(y)) { side.set(y, opp(sx)); q.push(y); } else if (side.get(y) === sx && (x.target === y.nid || y.target === x.nid)) return null;   // a three-way brawl
      }
    }
    for (const o of side.keys()) if (this.seen(o) || o.lured || (o.held && o.held > this.t)) return null;
    return [...side.values()].includes('b') ? side : null;
  }
  /* fight it out (patSettle) */
  private settleFight(side: Map<Creature, 'a' | 'b'>, seed: Creature) {
    const rules = this.host.blowRules ? this.host.blowRules() : null; if (!rules) return;
    const ids = new Map<string, Creature>(), rows = [...side].map(([o, sd]) => { ids.set(o.id, o); const d = o.d;
      const tg = o.state === 'flee' ? null : this.byNid.get(o.target);
      return { id: o.id, side: sd, hp: o.hp, max: o.max, atk: d.atk || 40, def: d.def || 30, dmg: d.dmg || [1, 2], every: (d.tele || .6) + (d.rec || 1.2), speed: d.speed || 3,
        flee: d.flee || 0, timid: d.temper === 'timid' || o.state === 'flee', target: tg ? tg.id : null, d }; });
    const res = this.SIM.resolveEncounter(rows, { rng: this.prng, hit: rules.hit, mit: (v: number, f: { id: string; side: 'a' | 'b'; hp: number }) => rules.mit(v, (f as unknown as { d: Species }).d, this.prng) }, this.SIM.PATROL_CFG);
    this.stats.fightsSettled++;
    for (const r of res.rows) if (r.out === 'dead') { const o = ids.get(r.id)!, k = r.killer ? ids.get(r.killer) : undefined; if (!o.dead) { this.kill(o, k && !k.dead ? k : null); this.stats.fightDead++; } }
    if (!res.winner) {   // a draw (time ran out): the side worse off breaks away, so the two do not fall on each other again at once
      const frac = (sd: string) => { const l = res.rows.filter(x => x.out === 'stood' && side.get(ids.get(x.id)!) === sd); return l.length ? l.reduce((a, x) => a + x.hp / ids.get(x.id)!.max, 0) / l.length : 9; };
      const lose = frac('a') <= frac('b') ? 'a' : 'b'; for (const r of res.rows) if (r.out === 'stood' && side.get(ids.get(r.id)!) === lose) r.out = 'fled';
    }
    for (const r of res.rows) {
      const o = ids.get(r.id)!; if (r.out === 'dead' || o.dead) continue;
      if (r.hp < o.hp) o.lastHurt = this.t; o.hp = Math.max(1, Math.min(o.max, r.hp)); o.settledAt = this.t; o.target = 0; o.threat = 0; o.mode = 'melee';
      if (r.out === 'fled') { this.stats.fightFled++; this.away(o, [...side.keys()]); }
      o.state = o.feed && r.out !== 'fled' ? 'idle' : 'return'; o.why = r.out === 'fled' ? 'got away from a fight' : 'won a fight';
    }
    void seed;
  }
  /* one that got away is put down out of reach of the fight, out of everyone's sight (patAway) */
  private away(o: Creature, list: Creature[]) {
    const foes = list.filter(f => f !== o && !f.dead); let cx = o.s.x - 1, cy = o.s.y;
    if (foes.length) { cx = foes.reduce((a, f) => a + f.s.x, 0) / foes.length; cy = foes.reduce((a, f) => a + f.s.y, 0) / foes.length; }
    let ax = o.s.x - cx, ay = o.s.y - cy; const l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l;
    for (const r of [16, 12, 20, 8, 5]) for (const turn of [0, .5, -.5, 1, -1, 1.6, -1.6]) {
      const c = Math.cos(turn), s = Math.sin(turn), x = o.s.x + (ax * c - ay * s) * r, y = o.s.y + (ax * s + ay * c) * r;
      if (this.prot(x, y) || !this.stand(x, y)) continue; let seen = false; this.host.playersNear(this.realmId, x, y, ACTIVE_RADIUS, () => { seen = true; }); if (seen) continue;
      this.put(o, x, y); return true;
    }
    return false;
  }
  /* a creature killed by another (a blow, or a settled fight): it dies once and leaves remains; a predator that killed its prey feeds */
  kill(c: Creature, by: Creature | null) {
    if (c.dead) return; c.hp = 0; c.dead = true; this.stats.killed++; this.remove(c, true);
    if (this.host.creatureSlain) this.host.creatureSlain(c, by);
    if (by) this.fed(by, c);
  }
  /* after a kill (ecology.js ecoDied): a predator that ate stays at the body a while and is not hungry again until its meal is spent */
  fed(by: Creature, prey: Creature) { if (by.dead || !this.preys(by.d, prey)) return; by.fedAt = this.t; by.feed = { x: prey.s.x, y: prey.s.y, until: this.t + 12 + this.prng() * 8 }; }

  /* damage from a character's blow (game.js damageMon / killMon / provoke / ecoHurt). Returns true when it killed the creature. */
  /* the Greenhand standing (game.js ecoSeesPlayer, src/greenhand.js ghHeld): a creature that would go for this character on sight
     leaves a Greenhand be, unless the character (or its pet) struck it within the last minute; a practice creature never holds back */
  private held(c: Creature, p: PlayerView): boolean {
    if (c.practice) return false; if (this.host.spared && this.host.spared(p)) return true;   // just restored at a shrine, even from one it struck before it fell
    if (!this.host.greenhand || !this.host.greenhand(p)) return false;
    if (this.t - (c.ghStruck?.get(p.nid) ?? -1e9) < 60) return false;
    if (this.host.greenhandNote) this.host.greenhandNote(c, p);
    return true;
  }
  /* PL-07-01: a character (or its pet) killed one of this spawner's: the ground is hunted, and its next turn may come sooner */
  private huntedBy(s: Spawner, from: PlayerView) {
    const o: any = from && (from as unknown as Creature).pet && this.host.petOwner ? this.host.petOwner(from as unknown as Creature) : from, id = o && o.characterId;
    if (!id || !this.hunting!.may(s)) return;   // a townsman's, a guard's or another creature's kill is not hunting
    this.hunting!.killed(id, s, this.t); const speed = this.hunting!.speedAt(s, this.t);
    if (speed > 1) s.next = Math.min(s.next, this.t + Math.max(BUSY.minS, this.respOf(s) / speed));
  }
  hurt(c: Creature, dmg: number, from: PlayerView, turn = true): boolean {   // turn false: a blow it cannot answer (a town guard's, MP-04-03b): it keeps on whom it was after
    if (c.dead) return false;
    if (c.pet && this.host.petHurt) return this.host.petHurt(c, dmg, from);   // the PvP law, part 3c: a pet is its owner's, never the wild's
    if (c.aloft) this.land(c);
    c.lastHurt = this.t; c.seenAt = this.t;
    if (from && from.nid) { const st = c.ghStruck || (c.ghStruck = new Map()); st.set(from.nid, this.t); const o = (from as unknown as Creature).pet && this.host.petOwner ? this.host.petOwner(from as unknown as Creature) : null; if (o) st.set(o.nid, this.t); if (this.host.spareOver) this.host.spareOver(o ? o.nid : from.nid); }   // the Greenhand's self-defence (held)
    this.reveal(c);   // MP-04-04c (game.js damageMon, provoke): any blow or spell, even one that does nothing, brings it out
    c.pacified = 0;   // MP-05-08c (game.js damageMon): any harm ends Peacemaking
    if (dmg > 0 && bindBreak(c.mg || (c.mg = {}), c, this.t) && this.host.unbound) this.host.unbound(c);   // QA III #506 (game.js damageMon): a wound breaks a bind, not a Paralyzing Blow's hold
    if (c.raid && dmg > 0 && this.host.raidStruck) this.host.raidStruck(c, Math.min(dmg, c.hp), from);
    c.hp -= dmg;
    if (c.hp <= 0) { c.hp = 0; c.dead = true; this.stats.killed++; this.remove(c, true); if (this.hunting) this.huntedBy(c.sp, from); if (this.host.creatureFell) this.host.creatureFell(c, from, this.t); return true; }   // dies once; the spawner refills at its pace
    const d = c.d;
    if (c.state === 'flee' && this.runners.size && this.runners.has(c)) return false;   // 2026-12-24: running for help, it does not turn round for a blow (only its death stops it)
    if (d.temper === 'timid' || (d.flee && c.hp / c.max < d.flee && !c.fleeDone)) {   // prey bolts; a creature with a retreat rule runs when badly hurt
      if (c.state === 'tele') return false;
      if (d.temper !== 'timid') c.fleeDone = true;
      if (c.state !== 'flee') { c.fleeT0 = this.t; c.fleeUntil = this.t + 5 + this.rng() * 3; }
      c.state = 'flee'; c.threat = from.nid; c.target = 0; c.why = d.temper === 'timid' ? 'hurt and frightened' : 'badly wounded (' + Math.round(c.hp / c.max * 100) + '%)'; if (turn && d.temper !== 'timid') this.runForHelp(c, from); return false;
    }
    if (!turn) return false;
    if (this.setOn(c)) return false;   // MP-05-08c (game.js damageMon): a provoked creature keeps to its foe until the song wears off
    if (c.state !== 'tele' && c.state !== 'rec') { if (c.state !== 'stalk' && this.afield(c)) c.anchor = { x: c.s.x, y: c.s.y }; c.state = 'stalk'; c.target = from.nid; c.why = 'attacked'; this.callPack(c, from); }
    else if (!c.target) c.target = from.nid;
    return false;
  }
  rand() { return this.rng(); }
  /* MP-04-01c (server/src/world/raids.ts): a raider walked by the raid near someone (its species' step, sliding round what is in the
     way), set down out of everyone's sight, and whether it was stepped this tick or the last (someone is near) */
  walk(c: Creature, x: number, y: number, spd: number) { this.stepTo(c, x, y, spd); }
  setDown(c: Creature, x: number, y: number) { return this.put(c, x, y); }
  live(c: Creature) { return this.ticks - c.liveTick <= 1; }

  /* ---------- MP-05-07: pets (server/src/world/pets.ts) ---------- */
  /* a tamed creature leaves the wild (TASKS.tame): its spawner gets the vacancy, its pack lets it go, whoever fought it gives up;
     it stays in the world as a pet. Taken out of everyone's view and put back, so every client meets it again as a pet. */
  adopt(c: Creature, pet: PetState) {
    if (!this.creatures.has(c) || c.pet) return false;
    this.unrally(c); c.sp.n--; this.campLeft(c.sp, false); c.sp = petSpawner(c.type); c.sp.n = 1;
    for (const o of this.creatures) { if (o.leader === c) o.leader = null; if (o.target === c.nid && !o.pet) { o.state = 'return'; o.target = 0; } }
    c.aloft = undefined; c.leader = null; c.pet = pet; keepCoat(c, pet); c.held = 0; c.state = 'idle'; c.act = 'following'; c.target = 0; c.threat = 0; c.why = ''; c.home = { x: c.s.x, y: c.s.y }; c.fleeDone = false;
    this.host.unplace(c); this.host.place(c); return true;
  }
  /* UOR-3g: a pet that changed master through a trade: taken out of everyone's view and put back, so every client meets it again
     as the new owner's (yours, or "Dorna's brown hare") */
  reown(c: Creature) { if (!this.creatures.has(c) || !c.pet) return false; this.host.unplace(c); this.host.place(c); return true; }
  /* a pet put back into the world (its owner came in): its saved id when free, else a new one; null when it cannot stand there */
  petAt(type: string, x: number, y: number, hp: number, pet: PetState, id?: string): Creature | null {
    if (!this.data.species[type] || !this.petStand(x, y)) return null;
    const keep = !!id && this.host.claimId(this.realmId, id);
    const c = this.born(petSpawner(type), x, y, 0, x, y, null, keep ? id : this.host.actorId(this.realmId, 'mon:' + type));
    if (this.host.petMaxHp) c.max = this.host.petMaxHp(type, pet.q, pet.gr);   // its grade's health (SK.PET_QUALITY) and the toughness it has learned (SK.PET_GROW)
    else if (pet.gr && pet.gr.h) c.max += pet.gr.h;
    if (pet.q !== undefined && (!this.host.qualityOk || this.host.qualityOk(type, pet.q))) c.q = pet.q;
    c.hp = Math.max(1, Math.min(c.max, hp)); c.pet = pet; c.act = 'following'; if (pet.hue && RH.ok(type, pet.hue)) c.hue = pet.hue; keepCoat(c, pet); return c;   // owner 12-19: its rare coat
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
  /* ---------- MP-05-08c: the bard's songs (server/src/world/bard.ts) ---------- */
  /* calmed by Peacemaking (game.js m.pacified > GT) */
  calm(c: Creature) { return !!c.pacified && c.pacified > this.t; }
  /* set on a creature by Provocation and still after it (game.js m.provoked) */
  setOn(c: Creature) { return !!c.provoked && c.provoked > this.t && (c.state === 'stalk' || c.state === 'tele' || c.state === 'rec') && !!this.wild(c.target); }
  /* peaceUse: calmed for `secs`; it drops its quarry and its provocation and stands where it is (unless it is running) */
  pacify(c: Creature, secs: number) {
    c.pacified = this.t + secs; c.provoked = 0; c.target = 0;
    if (c.state !== 'flee') { c.state = 'idle'; c.act = 'calmed'; c.why = 'calmed by music'; }
  }
  /* enticeUse: drawn to the bard's spot (game.js m.lured, as Herding) */
  entice(c: Creature, x: number, y: number, secs: number) { this.herd(c, x, y, secs); c.why = 'drawn by music'; c.pacified = 0; c.provoked = 0; }
  /* provokeUse: a and b set on each other for `secs` */
  provoke(a: Creature, b: Creature, secs: number) {
    for (const [c, o] of [[a, b], [b, a]] as const) {
      if (c.state !== 'stalk' && c.trip) c.anchor = { x: c.s.x, y: c.s.y };
      c.lured = undefined; c.pacified = 0; c.provoked = this.t + secs; c.target = o.nid; c.threat = 0; c.why = 'provoked against ' + o.d.n;
      if (c.state !== 'tele' && c.state !== 'rec') c.state = 'stalk';
    }
  }
  /* a failed song: it goes for the bard (game.js provokeUse / enticeUse failure) */
  rile(c: Creature, nid: number) {
    c.pacified = 0; c.provoked = 0; c.lured = undefined; c.target = nid; c.why = 'angered by music';
    if (c.state !== 'tele' && c.state !== 'rec') { if (c.trip && c.state !== 'stalk') c.anchor = { x: c.s.x, y: c.s.y }; c.state = 'stalk'; }
  }
  /* would it go for a character on sight (game.js ecoEnemy(m, P))? */
  playerFoe(c: Creature) { return this.enemyOfPlayers(c.d); }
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
  /* 2026-12-19 (owner: "two horses follow me, one is on top of the other"; game.js petSpot): each of an owner's followers makes for
     its own spot behind them (shared/petorders.js followSpot), by its place among them this tick (the population is stepped in one
     order); a spot it may not stand on gives way to the first one */
  private spotT = -1; private spotN = new Map<number, number>();
  private petSpot(c: Creature, o: PlayerView) {
    if (this.spotT !== this.t) { this.spotT = this.t; this.spotN.clear(); }
    const k = this.spotN.get(o.nid) || 0; this.spotN.set(o.nid, k + 1);
    const s = PO.followSpot(o.s.x, o.s.y, k); return this.petStand(s.x, s.y) ? s : PO.followSpot(o.s.x, o.s.y, 0);
  }
  /* petTick: follow a step behind the owner (catching up at once from far away), stay, or go for the creature named and strike it
     at the species' pace. Root and slow hold it as any creature (stepTo). Heals slowly once it has not been hurt for a while. */
  private petAct(c: Creature) {
    if (c.summon) return this.summonAct(c);
    const pt = c.pet!, d = c.d, o = this.host.petOwner ? this.host.petOwner(c) : null;
    if (pt.order === 'guard') this.guardLook(c, o);   // controls C14: whoever attacks the owner (shared/petorders.js)
    const fights = PO.fights(pt.order) && pt.tgt > 0;
    let t = fights ? this.byNid.get(pt.tgt) : undefined;
    if (t && (t.dead || t.pet)) t = undefined;
    const foe = fights && !t && this.host.petFoe ? this.host.petFoe(c, pt.tgt) : null;   // the PvP law, part 3c: a character or another's pet
    if (pt.order === 'attack' && !t && !foe) { pt.order = 'follow'; pt.tgt = 0; }
    if (pt.order === 'guard' && pt.tgt && !t && !foe) pt.tgt = 0;   // guard: that one is gone, keep guarding
    const ts = t ? t.s : foe;
    const goal = ts ? ts : PO.holds(pt.order) || !o ? null : this.petSpot(c, o);
    if (goal) {
      const dd = Math.hypot(goal.x - c.s.x, goal.y - c.s.y), held = !!(c.rootUntil && c.rootUntil > this.t);
      if (!ts && o && Math.hypot(o.s.x - c.s.x, o.s.y - c.s.y) > PET.follow.catchUp && !held) {   // stairs, a recall: it is beside you again
        const at = this.petStand(goal.x, goal.y) ? goal : o.s; c.s.x = at.x; c.s.y = at.y; c.act = 'following';
      } else if (dd > (ts ? (d.reach || 1.2) * .9 : PO.SPOT.near)) { this.followTo(c, goal.x, goal.y, d.speed); c.act = ts ? 'attacking' : 'following'; }   // stage 5: round a fence, not pressed on it
      else { if (ts) this.face(c, ts.x, ts.y); c.act = ts ? 'attacking' : 'following'; }
    } else c.act = PO.holds(pt.order) ? 'staying' : 'waiting';
    c.state = ts ? 'stalk' : 'idle'; c.target = 0;
    if (ts && d.breath) { if (this.t - c.fightAt > 2) c.r2At = Math.max(c.r2At, this.t + DR.BREATH.first); c.fightAt = this.t; }   // a tame dragon's breath, in place of a bite, never at the start of a fight
    if (ts && this.t >= pt.ready && Math.hypot(ts.x - c.s.x, ts.y - c.s.y) <= (d.reach || 1.2) + .2 && this.los(c.s.x, c.s.y, ts.x, ts.y)) {
      pt.ready = this.t + ((d.tamed && d.tamed.rec) || d.rec || 1.2) + .4; this.stats.strikes++;
      if (d.breath && this.t >= c.r2At && this.host.petBreathes) { c.r2At = this.t + DR.BREATH.every; this.host.petBreathes(c, t ? t.nid : pt.tgt); } else
      if (t) { if (this.host.petStrikes) this.host.petStrikes(c, t); } else if (this.host.petStrikesFoe) this.host.petStrikesFoe(c, pt.tgt);
    }
    if (c.hp < c.max && this.t - c.lastHurt > PET.calm && !c.poison) c.hp = Math.min(c.max, c.hp + PET.regen * STEP);
  }
  /* controls C14, guard (shared/petorders.js): a guarding pet keeps the one it is fighting while that one stays within GUARD.leash of
     the owner; otherwise, once a second, it looks for whoever attacks the owner within GUARD.radius: a creature hunting the owner, or
     a character who harmed the owner in the last GUARD.memory seconds (the world's petGuardFoes, under the law as an attack order is) */
  private guardLook(c: Creature, o: PlayerView | null) {
    const pt = c.pet!; if (!o) { pt.tgt = 0; return; }
    if (pt.tgt) {
      const t = this.byNid.get(pt.tgt), at = t && !t.dead && !t.pet ? t.s : this.host.petFoe ? this.host.petFoe(c, pt.tgt) : null;
      if (at && PO.guardKeeps(o.s, at)) return; pt.tgt = 0;
    }
    if (this.t < (pt.look || 0)) return; pt.look = this.t + PO.GUARD.look;
    const list: { id: number; x: number; y: number }[] = [];
    this.host.creaturesNear(this.realmId, o.s.x, o.s.y, PO.GUARD.radius, h => { if (h !== c && !h.dead && !h.pet && h.target === o.nid && h.state === 'stalk') list.push({ id: h.nid, x: h.s.x, y: h.s.y }); });
    if (this.host.petGuardFoes) for (const f of this.host.petGuardFoes(c, o)) list.push(f);
    const pick = PO.guardPick(o.s, list); if (pick) pt.tgt = pick.id;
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
    } else {
      if (pt.order === 'guard') this.guardLook(c, o);   // controls C14: a controlled summon guards as a pet does
      if (PO.fights(pt.order) && pt.tgt > 0) {
        const t = this.byNid.get(pt.tgt), foe = t && !t.dead && !t.pet ? null : this.host.petFoe ? this.host.petFoe(c, pt.tgt) : null;   // the PvP law, part 3c: or a character, or another's pet
        if (t && !t.dead && !t.pet) { tn = t.nid; tp = t.s; } else if (foe) { tn = pt.tgt; tp = foe; } else if (pt.order === 'attack') { pt.order = 'follow'; pt.tgt = 0; } else pt.tgt = 0;
      }
    }
    const reach = c.d.reach || CONJURE.reach, rng = sm.ranged ? sm.ranged[3] : 0, dd = tp ? Math.hypot(tp.x - c.s.x, tp.y - c.s.y) : 0;
    const sees = !!tp && this.los(c.s.x, c.s.y, tp.x, tp.y);
    const goal = tp ? (dd <= reach || (rng && dd <= rng && sees) ? null : tp) : sm.wild || PO.holds(pt.order) || !o ? null : this.petSpot(c, o);
    if (goal) {
      const gd = Math.hypot(goal.x - c.s.x, goal.y - c.s.y), held = !!(c.rootUntil && c.rootUntil > this.t);
      if (!tp && o && Math.hypot(o.s.x - c.s.x, o.s.y - c.s.y) > PET.follow.catchUp && !held) { const at = this.petStand(goal.x, goal.y) ? goal : o.s; c.s.x = at.x; c.s.y = at.y; }
      else if (gd > (tp ? reach * .9 : PO.SPOT.near)) this.followTo(c, goal.x, goal.y, c.d.speed);   // stage 5
    } else if (tp) this.face(c, tp.x, tp.y);
    c.act = tp ? 'attacking' : sm.wild ? 'waiting' : PO.holds(pt.order) ? 'staying' : 'following';
    c.state = tp ? 'stalk' : 'idle'; c.target = 0;
    if (!tp || this.t < pt.ready || !sees) return;
    if (dd <= reach + .2) { pt.ready = this.t + (c.d.rec || 1.8); this.stats.strikes++; if (this.host.conjuredStrikes) this.host.conjuredStrikes(c, tn, 'melee'); }
    else if (sm.ranged && dd <= rng) { pt.ready = this.t + sm.ranged[2]; this.stats.strikes++; if (this.host.conjuredStrikes) this.host.conjuredStrikes(c, tn, 'ranged'); }
  }

  /* ---------- Server Living World step 1: the population through a restart, and creatures nobody is near ---------- */
  /* the population as the offline save's creature rows, each spawner's seconds to its next spawn, and the dice */
  pack(): PopulationSave {
    const packNo = new Map<Creature, number>(); let n = 0;
    const lead = (c: Creature) => { const l = c.trip ? c.trip.was.get(c) || null : c.leader; return l && this.creatures.has(l) ? l : null; };   // MP-04-04b: out on a trip, its own pack
    for (const c of this.creatures) { const l = lead(c); if (!c.pet && !c.practice && !c.passing && !c.gm && l && !packNo.has(l)) packNo.set(l, ++n); }
    const list = [...this.creatures].filter(c => !c.pet && !c.practice && !c.passing && !c.gm).map(c => ({ id: c.id, type: c.type, sp: c.sp.key, x: c.s.x, y: c.s.y, hp: c.hp, hx: c.home.x, hy: c.home.y,
      pack: packNo.get(lead(c) || c) || 0, lead: packNo.has(c), hidden: c.hidden, bag: c.bag ? c.bag.items : undefined, hue: c.hue, q: c.q }));   // owner 12-19: and a rare coat   // MP-04-04c: the save keeps who lies hidden (the game's flag); MP-05-08b: and a rolled pack (SF-QA-024's bag)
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
      capOf: k => { const s = typeof k === 'string' ? byKey.get(k) : undefined; return s ? Math.max(s.max, s.nightMax || 0) : 0; }, maxHp: t => species[t].hp, validHue: RH.ok, validQ: (t, q) => !!this.host.qualityOk && this.host.qualityOk(t, q) });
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
      c.hidden = !!r.hidden;   // MP-04-04c
      if (r.q !== undefined) c.q = r.q;   // owner 12-19: its quality grade (validQ kept only a known one)
      if (r.hue) c.hue = r.hue;   // owner 12-19: a rare coat (SIM.unpackCreatures kept only one its kind can wear)
      if (Array.isArray(r.bag)) c.bag = { items: r.bag.filter((it: any) => it && typeof it.id === 'string' && typeof it.sid === 'string'), ver: 0 };   // MP-05-08b: what is left in a rolled pack, never refilled
      c.hp = Math.min(c.max, r.hp); if (c.hp < c.max || Math.hypot(x - r.hx, y - r.hy) > FAR_FROM_HOME) c.state = 'return';   // a hurt creature walks home and heals there, as after any fight; one saved out on a trip walks home (ecoRestore)
      if (s.cp) { s.cp.alive++; s.cp.ever = true; }   // counted back in, not a replenishment (ecology.js ecoRestore)
      if (r.pack) { if (r.lead) leaders.set(r.pack, c); else followers.push([c, r.pack]); }
      out.restored++;
    }
    for (const [c, p] of followers) { const l = leaders.get(p) || null; c.leader = l; if (l) l.led = true; }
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
      if (c.state === 'idle' && (c.hp >= c.max || c.trip)) { c.lone = 0; continue; }
      c.lone += dt; if (c.lone < after) continue;
      const base = c.trip ? c.anchor || c.trip.leader.s : c.home;   // MP-04-04b: one out on a trip is back with it, not home
      let seen = false; this.host.playersNear(this.realmId, base.x, base.y, ACTIVE_RADIUS, () => { seen = true; }); if (seen) continue;
      if (this.stand(base.x, base.y)) { c.s.x = base.x; c.s.y = base.y; this.host.place(c); }
      this.unrally(c); if (!c.trip) c.anchor = null; c.feed = undefined; c.settledAt = undefined;
      c.state = 'idle'; c.act = 'idle'; c.target = 0; c.threat = 0; c.why = ''; c.hp = c.max; c.ward = c.d.ward || 0; c.mode = 'melee'; c.fleeDone = false; c.wStuck = 0; c.speed = 0; c.changed = false; c.lone = 0; c.poison = undefined; c.mg = undefined; c.lured = undefined;
      n++; this.stats.settled++;
    }
    return n;
  }
  count() { let stalking = 0, fleeing = 0; for (const c of this.creatures) { if (c.state === 'stalk') stalking++; else if (c.state === 'flee') fleeing++; } this.stats.stalking = stalking; this.stats.fleeing = fleeing; return this.creatures.size; }
}
