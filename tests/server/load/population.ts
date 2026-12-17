/* MP-10-01 — the bot population: many characters with roles, played over the real WebSocket gateway the way the page plays them.
   docs/server/LOAD_POPULATION.md has the roles, the mix and how the soak runner (tests/server/load/soak.ts) uses this.

   Everything here talks to a server through a Target: its base URL, a database pool (to make sessions and to place characters
   and hand out tools before they first log in, as the other server tests do) and a way to make a session. The soak runner's
   in-process target starts the server with tests/server/helpers.ts; a child-process target (MP-03-02's runner) or any other server
   on a local test database plugs in by implementing the same three things. Nothing here reads the server's memory.

   Roles (each one a path of the server that a real crowd exercises):
     walker   walks at random (movement intents, interest management, the send queues)
     hunter   starts near a weak hostile spawner, takes war mode, walks at the nearest creature, swings, loots its own kills,
              asks the shrine for a body when it dies (combat, creature AI, deaths, remains, saves after loot)
     miner    stands at a rock face near the Quay with a pickaxe and mines it; drops its ore now and then (gathering, node
              contention, the resources system, ground piles)
     trader   stands at the Quay provisioner and buys bandages and sells them by the lot (counter commands, D-03 purses, the market, the
              confirmed-value save queue)
     banker   stands at the Quay banker and deposits and withdraws (bank rows, saves)
     talker   walks a little and speaks overhead lines (speech fan-out, the chat limiter)
     churner  walks, then leaves and comes back every minute or two (hello, character loads, the logout path, first views)
   Launch roles (PL-04, the launch mix `MIXES.launch`; the default mix keeps the seven above):
     crafter  stands at the bench nearest the Quay with tongs, iron, pine and straps and makes lockboxes (Tinkering: the crafting
              path, station checks, inputs used up, the confirmed craft saves)
     mage     hunts like a hunter with spells: prepares Arcane Arrow and releases it at the nearest creature, Lesser Mend on itself
              when hurt, meditates when out of mana (casting, reagents, mana, spell damage)
     tamer    walks to the rats and hares nearest the Quay and tames them, then lets each tamed pet go again (Animal Taming, pets)
     thief    renounces its Greenhand standing and works the thieves' corner at the edge of the PvP field: snoops on another thief
              or a PvP fighter within reach and steals from it (Snooping, Stealing, the theft saves, crimes)
     pvp      renounces its Greenhand standing and fights in a group on the field east of the Quay: two sides per group of four,
              war mode on the nearest bot of the other side, a bandage when hurt, back from the shrine after a death (PvP blows,
              deaths, full loot, the PvP law: criminals and murderers)
   Gameplay roles (launch QA, PR #631 campaign; the gameplay mix `MIXES.gameplay`, 200 bots in the owner's shares; places and paths in
   tests/server/load/gameplay.ts):
     dungeon   walks from the surface stair of the tier-1 dungeon down level by level (a distance field to each stair down), fights
               what stands in its way, loots its kills and fights the strongest creature at the bottom (stairs, dungeon creatures,
               bosses, deaths far from a shrine: back from the bound shrine and down again)
     sailor    buys a sloop deed from the shipwright, places her on the water, boards, raises the anchor, sails forward and back,
               drops the anchor, goes ashore and dry-docks her (the deed comes back), again and again (ships, the shipwright, orders)
     houser    places a timber cottage from a deed near the Quay (or finds the one it owns), opens its door with its key, secures a
               lockbox inside, puts a spyglass in and takes it out again, walks out and shuts the door (housing, keys, storage)
     trade     two bots of a pair at the bank swap a spyglass, bandages or a little gold through the secure trade window: open, add,
               accept when the offer has settled (MP-06-02 trade, the two-character transaction)
     resurrect renounces its Greenhand standing, fights stronger creatures near the Quay without healing until it dies, walks as a
               ghost to the shrine, is restored there and walks back to its body to take everything from it (death, full loot of
               one's own body, resurrection)
   Bots never send anything the page could not send. Refusals are counted, not failures: a crowd gets refused (an empty face,
   a full purse). What fails a run is decided by the runner (world errors, disconnects, ceilings). */
import crypto = require('node:crypto');
import WebSocket = require('ws');
import type pg = require('pg');
import COL = require('../../../shared/collision');
import P = require('../../../shared/protocol');
import R = require('../../../shared/release');
import GH = require('../../../shared/greenhand');
import HO = require('../../../shared/housing');
import SHX = require('../../../shared/ships');
import { flowTo, gameplayPlaces, houseSites, AUDIT_GOODS, type GameplayPlaces, type HouseSite } from './gameplay';
import { findRepoRoot } from '../../../server/src/config';
import { loadTerrain, type Terrain } from '../../../server/src/world/terrain';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';

const ROOT = findRepoRoot();
/* SK.TAME_MIN (src/skills.js): the lowest Animal Taming that may try each species */
const SKT: Record<string, number> = (() => { try { const m = /SK\.TAME_MIN\s*=\s*(\{[^}]*\})/.exec(require('node:fs').readFileSync(require('node:path').join(ROOT, 'src/skills.js'), 'utf8')); return m ? Function('return ' + m[1])() : {}; } catch { return {}; } })();
const RENOUNCE_LINE: string = GH.RENOUNCE_LINE;   // the owner's revoking line (2026-12-17), said twice
const DEBUG_ROLE = process.env.LOAD_DEBUG_ROLE || '';   // print what one role's bots are told (not state or views)
export const REALM = 'anniabreen';
const RT = `/api/realms/${REALM}/characters`;
const SHOP = 'Gus, provisioner', BANK = 'Odile, banker';

export type Role = 'walker' | 'hunter' | 'miner' | 'trader' | 'banker' | 'talker' | 'churner' | 'crafter' | 'mage' | 'tamer' | 'thief' | 'pvp'
  | 'dungeon' | 'sailor' | 'houser' | 'trade' | 'resurrect';
export const ROLES: Role[] = ['walker', 'hunter', 'miner', 'trader', 'banker', 'talker', 'churner', 'crafter', 'mage', 'tamer', 'thief', 'pvp', 'dungeon', 'sailor', 'houser', 'trade', 'resurrect'];
const none = Object.fromEntries(ROLES.map(r => [r, 0])) as Record<Role, number>;
/* the default mix: shares of the population (the rest of a rounding goes to walkers) */
export const MIX: Record<Role, number> = { ...none, hunter: .35, walker: .2, miner: .12, trader: .1, banker: .05, talker: .1, churner: .08 };
/* named mixes (--mix launch): `launch` is PL-04's MMO crowd, every role; 25 bots already hold each one */
export const MIXES: Record<string, Record<Role, number>> = {
  default: MIX,
  launch: { ...none, hunter: .2, walker: .12, miner: .09, trader: .07, banker: .05, talker: .07, churner: .06, crafter: .07, mage: .08, tamer: .05, thief: .06, pvp: .08 },
  /* the owner's 200-player gameplay test (launch QA, PR #631 campaign): 40 PvE (30 hunters, 10 who die and fetch their body), 30 PvP,
     30 gatherers and crafters, 20 tamers, 20 mages, 15 merchants and traders (5 at the shop, 4 at the bank, 6 trading in pairs),
     15 dungeon adventurers, 10 sailors, 10 housing players, 10 new and reconnecting players */
  gameplay: { ...none, hunter: 30 / 200, resurrect: 10 / 200, pvp: 30 / 200, miner: 15 / 200, crafter: 15 / 200, tamer: 20 / 200, mage: 20 / 200,
    trader: 5 / 200, banker: 4 / 200, trade: 6 / 200, dungeon: 15 / 200, sailor: 10 / 200, houser: 10 / 200, churner: 10 / 200 },
};
/* roles that renounce their Greenhand standing on their first login (a Greenhand can neither steal nor fight players) */
const RENOUNCES: Role[] = ['thief', 'pvp', 'resurrect'];   // resurrect: a Greenhand keeps its belongings at death, so its body would be empty
const BRAM = 'Bram Keelson, shipwright';
/* a sailor's voyage: orders said aloud aboard, each with the wait before the next; then ashore */
const SAIL: [string, number][] = [['raise anchor', 1500], ['forward', 8000], ['stop', 1500], ['back', 8000], ['stop', 1500], ['drop anchor', 1500], ['leave', 3000]];
/* creatures a 50.0 tamer may try (SK.TAME_MIN in src/skills.js, at most 50) */
const TAMABLE = new Set(['hare', 'rat', 'deer', 'boar', 'hound', 'wreckcrab', 'bear']);

export interface Target {
  base: string;                 // http://localhost:port, or a staging realm's https URL (soak.ts's hosted target, never production)
  db: pg.Pool;                  // the server's database (a local test database, or the staging realm's)
  /* a session for bot i (role: its role); accountId lets the population find the bot's character from an earlier run */
  newSession(i: number, role: Role): Promise<{ token: string; csrf: string; accountId?: string }>;
  reuse?: boolean;              // hosted: bot accounts are stable (one per role and index), so their characters are played again, not made anew
  headers?: Record<string, string>;   // sent with every request and WebSocket upgrade (a staging realm behind Cloudflare: x-origin-secret)
  release?: { build?: string; rules: string };   // the release the server's page was built from (else this checkout's)
  origin?: string;              // the Origin the realm allows (its PUBLIC_URL; else base)
  cookie?: string;              // the session cookie's name: sf_session, or __Host-sf_session on an https realm (server/src/config cookiePrefix)
}

/* ---------- seeded randomness (the same generator as the conservation harness) ---------- */
export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)), pick: <T>(l: T[]): T => l[Math.floor(next() * l.length)] };
}
type Rng = ReturnType<typeof rng>;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/* the role of bot i in a population of n with this mix: a fixed, interleaved order, so a ramp from 25 to 100 to 250 keeps the
   mix at every stage (bot 0..24 already hold every role in its share) */
export function roleOf(i: number, mix: Record<Role, number> = MIX): Role {
  const acc: Record<string, number> = {}; for (const r of ROLES) acc[r] = 0;
  let pick: Role = 'walker';
  for (let k = 0; k <= i; k++) {   // largest remainder: whoever is furthest below its share takes the next slot
    let best: Role = 'walker', gap = -Infinity;
    for (const r of ROLES) { const g = (mix[r] || 0) * (k + 1) - acc[r]; if (g > gap + 1e-9) { gap = g; best = r; } }
    acc[best]++; pick = best;
  }
  return pick;
}

/* ---------- the places the roles start at ---------- */
type XY = { x: number; y: number };
export interface Places { T: Terrain; hunts: { x: number; y: number; key: string }[]; faces: { x: number; y: number; tx: number; ty: number }[]; shop: XY; bank: XY; quay: XY;
  benches: XY[]; tames: XY[]; arena: XY; corner: XY; gp: GameplayPlaces }
let placesCache: Places | null = null;
export function places(): Places {
  if (placesCache) return placesCache;
  const T = loadTerrain(ROOT), ECO = loadEconomy(ROOT, T.hash), RES = loadResources(ROOT, T.hash);
  const pop = require('../../../server/data/population.json');
  const quay = T.spawns.quay;
  /* hunting grounds: weak hostile or territorial spawners on the surface (not a dungeon pocket), spread at least 60 m apart,
     nearest the Quay first (the same choice as the old PR #140's hunters, without its in-process reads) */
  const pockets: [number, number, number, string][] = RES.pockets || [];
  const inPocket = (x: number, y: number) => pockets.some(([px, py, r]) => Math.hypot(x - px, y - py) < r);
  const weak = pop.spawners.filter((s: any) => s.max > 0 && ['hostile', 'territorial'].includes(pop.species[s.type]?.temper) && pop.species[s.type].hp <= 80 && !inPocket(s.x, s.y) && !/^(sm|fx|tm):/.test(s.key))
    .sort((a: any, b: any) => Math.hypot(a.x - quay.x, a.y - quay.y) - Math.hypot(b.x - quay.x, b.y - quay.y));
  const hunts: Places['hunts'] = [];
  for (const s of weak) { if (hunts.every(h => Math.hypot(h.x - s.x, h.y - s.y) >= 60)) hunts.push({ x: s.x, y: s.y, key: s.key }); if (hunts.length >= 24) break; }
  if (!hunts.length) throw new Error('no hunting grounds found in population.json');
  /* rock faces of the lowest grade nearest the Quay, each with a place to stand within reach */
  const faces: Places['faces'] = [];
  const R0 = 140;
  for (let r = 0; r < R0 && faces.length < 40; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const tx = Math.floor(quay.x) + dx, ty = Math.floor(quay.y) + dy; if (tx < 0 || ty < 0 || tx >= RES.W || ty >= RES.H) continue;
    const b = RES.layer[ty * RES.W + tx]; if ((b & 3) !== 1) continue;
    if (faces.some(f => Math.hypot(f.tx - tx, f.ty - ty) < 3)) continue;
    const st = COL.nearestStand(T.world, tx + .5, ty + .5, 1.6); if (!st || Math.hypot(st.x - tx - .5, st.y - ty - .5) > 1.7) continue;
    faces.push({ x: st.x, y: st.y, tx, ty });
  }
  const post = (name: string) => { const p = ECO.posts.find((x: any) => x.name === name); if (!p) throw new Error('no post ' + name); return COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!; };
  /* launch roles: the benches nearest the Quay (a place to stand beside each), the rat and hare grounds nearest it, the field east
     of the Quay for the PvP groups (the Quay has no watch: resources.json watch.jur), the thieves' corner at the field's west edge */
  const besideOf = (x: number, y: number) => { for (const [dx, dy] of [[0, 1.3], [1.3, 0], [0, -1.3], [-1.3, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = x + .5 + dx, py = y + .5 + dy; if (COL.canStand(T.world, px, py)) return { x: px, y: py }; } return null; };
  const benches = (RES.stations as [string, number, number][]).filter(s => s[0] === 'bench').sort((a, b) => Math.hypot(a[1] - quay.x, a[2] - quay.y) - Math.hypot(b[1] - quay.x, b[2] - quay.y))
    .slice(0, 6).filter(s => Math.hypot(s[1] - quay.x, s[2] - quay.y) < 120).map(s => besideOf(s[1], s[2])).filter(Boolean) as XY[];
  const tames = pop.spawners.filter((s: any) => s.max > 0 && TAMABLE.has(s.type) && (SKT[s.type] ?? 99) <= 30 && !inPocket(s.x, s.y))
    .sort((a: any, b: any) => Math.hypot(a.x - quay.x, a.y - quay.y) - Math.hypot(b.x - quay.x, b.y - quay.y)).slice(0, 6)
    .map((s: any) => COL.nearestStand(T.world, s.x, s.y, 12)).filter(Boolean) as XY[];
  const arena = COL.nearestStand(T.world, quay.x + 34, quay.y + 6, 20) || quay, bk = post(BANK), corner = COL.nearestStand(T.world, arena.x - 10, arena.y - 4, 8) || arena;
  placesCache = { T, hunts, faces, shop: post(SHOP), bank: bk, quay, benches, tames, arena, corner, gp: gameplayPlaces(T, RES, pop, quay) };
  return placesCache;
}

/* ---------- counters the runner reads ---------- */
export interface Tally {
  sent: number; bytesIn: number; msgsIn: number; states: number; welcomes: number; refused: Record<string, number>; errors: Record<string, number>;
  engages: number; targetsGone: number; loots: number; deaths: number; restores: number; strokes: number; ore: number; buys: number; sells: number;
  deposits: number; withdrawals: number; lines: number; heard: number; reconnects: number; saved: number; unsaved: number;
  /* launch roles: craft attempts sent and pieces made; spells released and meditations; tames tried, tamed and let go; snoops,
     steals tried and stolen; PvP targets taken, blows between characters heard by the fighters, Greenhand standings renounced */
  crafts: number; crafted: number; casts: number; meditations: number; tames: number; tamed: number; freed: number;
  snoops: number; steals: number; stolen: number; pvpEngages: number; pvpBlows: number; renounced: number; bandages: number;
  /* QA audit LV11: what each role tried, what the server confirmed back to it (a value command answered 'saved', a stroke that gave ore, a piece
     made, a pet tamed, a theft that took something, a blow between fighters) and what it refused; per-message rate limits are counted apart */
  roles: Partial<Record<Role, { tries: number; done: number; refused: number }>>; rateLimited: number; savedBy: Record<string, number>;
  /* gameplay roles: dungeon levels entered (a stair the server took the bot down), the deepest level index, creatures killed in a
     dungeon, fights with the strongest creature at the bottom; ship deeds bought, ships placed, voyages, dry docks; houses placed, door
     opens, secure containers made, puts and takes; trades opened and completed; own bodies emptied; restores at the bound shrine;
     seeded: what the population put in packs before first logins (gold and the audited goods; journaled / counted for the audit) */
  levels: number; deepest: number; dungeonKills: number; bossFights: number; deeds: number; shipsPlaced: number; voyages: number; docked: number;
  housesPlaced: number; doors: number; secured: number; puts: number; takes: number; tradesOpened: number; trades: number; bodies: number; boundRestores: number;
  seeded: Record<string, number>;
  createMs: number[];           // character creation (POST) times, this run's new characters only
  /* deaths / restores: alive to ghost and back, from the bot's own state; targetsGone: a hunter's target left its view (killed, fled or out of sight) */
  closed: { role: Role; code: number; reason: string }[];   // closes nobody asked for
  welcomeMs: number[];          // hello sent to welcome received (every connect, churners included)
}
export const newTally = (): Tally => ({ sent: 0, bytesIn: 0, msgsIn: 0, states: 0, welcomes: 0, refused: {}, errors: {}, engages: 0, targetsGone: 0, loots: 0, deaths: 0, restores: 0,
  strokes: 0, ore: 0, buys: 0, sells: 0, deposits: 0, withdrawals: 0, lines: 0, heard: 0, reconnects: 0, saved: 0, unsaved: 0,
  crafts: 0, crafted: 0, casts: 0, meditations: 0, tames: 0, tamed: 0, freed: 0, snoops: 0, steals: 0, stolen: 0, pvpEngages: 0, pvpBlows: 0, renounced: 0, bandages: 0,
  roles: {}, rateLimited: 0, savedBy: {}, createMs: [], closed: [], welcomeMs: [],
  levels: 0, deepest: -1, dungeonKills: 0, bossFights: 0, deeds: 0, shipsPlaced: 0, voyages: 0, docked: 0, housesPlaced: 0, doors: 0, secured: 0, puts: 0, takes: 0,
  tradesOpened: 0, trades: 0, bodies: 0, boundRestores: 0, seeded: {} });
/* the messages that are not a role's work (walking, logging in, taking war mode) */
const NOT_WORK = new Set(['move', 'hello', 'war', 'resurrect']);

const LINES = ['Well met!', 'Any orcs about?', 'Selling bandages, cheap.', 'Where is the bank?', 'Lovely day on the Quay.', 'Anyone for a hunt?', 'Hail and well met.', 'Watch out for rats.'];

interface Seen { kind: string; x: number; y: number; hp?: number; max?: number; owner?: string; full?: boolean; name?: string; type?: string; characterId?: string; mon?: string; pile?: boolean; ship?: any }
type House = { id: string; plan: string; x: number; y: number; side: string };

/* ---------- one bot ---------- */
export class Bot {
  ws: WebSocket | null = null; ready = false; leaving = false; x = 0; y = 0; ghost = false; dir: number;
  seen = new Map<number, Seen>(); pack: { id: string; itemDef: string; qty: number }[] = []; bank: { id: string; itemDef: string }[] = [];
  keeper = 0; moveOn = false; faces: { x: number; y: number; tx: number; ty: number }[] = []; seq = 0; req = 0; target = 0; war = false; mining = false; nextAct = 0; nextChurn = 0; helloAt = 0; avoid = new Map<number, number>();
  /* launch roles: own nid, hp and mana from state.you; Greenhand minutes left; work under way; the spell to release; who is on the other side */
  nid = 0; hp = 0; hpMax = 0; mana = 0; gh = false; renouncing = false; busy = false; busyUntil = 0; release: { at: number; spell: string; nid: number } | null = null;
  foes: Set<string> | null = null; taming = 0; shrine: XY | null = null; marks: Set<string> | null = null; nextHeal = 0;
  headers: Record<string, string> = {}; origin = ''; rel: { build?: string; rules: string } | null = null;
  /* gameplay roles: name (from the welcome); the ghost's time of death and where the body lies; the dungeon level now; the ship, whether
     aboard, the voyage step and phase; the house, the site to place it on, its secure box and the step of a visit; the trade partner and
     the open trade, when to accept and which revision */
  gp: GameplayPlaces | null = null; myName = ''; ghostAt = 0; deathAt: XY | null = null; fetch: XY | null = null; level = -2; aim = 0;
  ship = 0; aboard = false; sailStep = 0; sailPhase: 'out' | 'dock' = 'out'; sailSpot: { lx: number; ly: number; cx: number; cy: number } | null = null; tries = 0;
  house: House | null = null; site: HouseSite | null = null; box: any = null; visit = 0; stored = false;
  invAt = 0; partner = ''; leader = false; tradeId = 0; tradeRev = 0; acceptAt = 0; offered = false;
  constructor(public i: number, public role: Role, public characterId: string, public cookie: string, public base: string, public r: Rng, public t: Tally,
    public home: { x: number; y: number; face?: { tx: number; ty: number } }) { this.dir = r.next() * Math.PI * 2; }

  async connect(): Promise<boolean> {
    this.ready = false; this.seen.clear(); this.keeper = 0; this.target = 0; this.war = false; this.mining = false; this.leaving = false; this.busy = false; this.release = null; this.renouncing = false;
    this.tradeId = 0; this.acceptAt = 0; this.offered = false; this.aboard = false; this.visit = 0;
    const ws = new WebSocket(this.base.replace(/^http/, 'ws') + '/ws', { headers: { ...this.headers, origin: this.origin || this.base, cookie: this.cookie } });
    this.ws = ws;
    const opened = await new Promise<boolean>(res => { ws.once('open', () => res(true)); ws.once('error', () => res(false)); ws.once('unexpected-response', () => res(false)); });
    if (!opened) { this.ws = null; return false; }
    ws.on('message', (d: Buffer) => { this.t.bytesIn += d.length; this.t.msgsIn++; let m: any; try { m = JSON.parse(String(d)); } catch { return; } this.on(m); });
    ws.on('close', (code: number, reason: Buffer) => {
      if (this.ws !== ws) return; this.ws = null; this.ready = false;
      if (!this.leaving) this.t.closed.push({ role: this.role, code, reason: String(reason) });
    });
    ws.on('error', () => {});
    this.helloAt = Date.now();
    this.send('hello', { characterId: this.characterId, release: this.rel || { build: R.buildId(ROOT) || undefined, rules: R.rulesHash(ROOT) } });
    const t0 = Date.now(); while (!this.ready && this.ws && Date.now() - t0 < 30_000) await sleep(50);
    return this.ready;
  }
  leave() { this.leaving = true; try { this.ws?.close(); } catch { /* */ } }
  send(type: string, p: object, id?: string) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    if (DEBUG_ROLE === this.role && type !== 'move') console.log(`[${this.role} ${this.i}] >>`, type, JSON.stringify(p).slice(0, 200));
    this.ws.send(JSON.stringify({ v: P.PROTOCOL_VERSION, type, id: id || `b${this.i}-${++this.req}`, p })); this.t.sent++; if (!NOT_WORK.has(type)) this.work().tries++; return true;
  }
  private work() { return this.t.roles[this.role] || (this.t.roles[this.role] = { tries: 0, done: 0, refused: 0 }); }
  private on(m: any) {
    const p = m.p || {};
    if (DEBUG_ROLE === this.role && !['state', 'actor.enter', 'actor.leave', 'folk', 'say', 'tiles'].includes(m.type)) console.log(`[${this.role} ${this.i}]`, JSON.stringify(m).slice(0, 300));
    switch (m.type) {
      case 'welcome': this.ready = true; this.t.welcomes++; this.t.welcomeMs.push(Date.now() - this.helloAt);
        if (p.character && p.character.name) this.myName = p.character.name;
        if (this.role === 'houser' && !this.house && Array.isArray(p.houses)) { const h = p.houses.find((x: any) => x.owner === this.myName); if (h) this.house = { id: h.id, plan: h.plan, x: h.x, y: h.y, side: h.side }; }
        break;
      case 'state': this.t.states++; if (p.you) { this.x = p.you.x; this.y = p.you.y; const g = !!p.you.ghost; if (g && !this.ghost) { this.t.deaths++; this.ghostAt = Date.now(); this.deathAt = { x: p.you.x, y: p.you.y }; }
          if (!g && this.ghost) { this.t.restores++; this.ghostAt = 0; if (this.role === 'resurrect') this.fetch = this.deathAt; this.target = 0; this.war = false; } this.ghost = g;
          this.aboard = !!p.you.sh;
          this.nid = p.you.nid || this.nid; this.hp = p.you.hp ?? this.hp; this.hpMax = p.you.hpMax ?? this.hpMax; this.mana = p.you.mana ?? this.mana; this.gh = !!p.you.gh; this.renounce(); }
        if (Array.isArray(p.moves)) for (const mv of p.moves) { const s = mv && this.seen.get(mv.nid ?? mv[0]); if (s && typeof (mv.x ?? mv[1]) === 'number') { s.x = mv.x ?? mv[1]; s.y = mv.y ?? mv[2]; } }
        break;
      case 'actor.enter':
        this.seen.set(p.nid, { kind: p.kind, x: p.x, y: p.y, hp: p.hp, max: p.max, owner: p.owner, full: p.full, name: p.name, type: p.type, characterId: p.characterId, mon: p.mon, pile: p.pile, ship: p.ship });
        if (p.kind === 'npc' && (p.name === SHOP || p.name === BANK)) this.keeper = p.nid;
        break;
      case 'actor.leave': { const s = this.seen.get(p.nid); if (s && s.kind === 'creature' && p.nid === this.target) this.t.targetsGone++; this.seen.delete(p.nid); if (p.nid === this.target) this.target = 0; break; }
      case 'remains': { const s = this.seen.get(p.nid); if (s) s.full = !!p.full; break; }
      case 'inv': this.pack = p.pack || []; this.invAt = Date.now(); break;
      case 'counter': if (Array.isArray(p.bank)) this.bank = p.bank; break;
      case 'say': this.t.heard++; break;
      case 'trade': this.onTrade(p); break;
      case 'gather': if (p.k === 'stroke') { this.t.strokes++; if (p.qty) { this.t.ore += p.qty; this.work().done++; } } else if (p.k === 'stop') this.mining = false; break;
      case 'craft': if (p.k === 'made' && p.success) { this.t.crafted++; this.work().done++; } else if (p.k === 'stop') { this.busy = false; this.nextAct = Date.now() + 1500; } break;
      case 'combat':
        if (p.k === 'saved') { this.t.saved++; this.t.savedBy[p.what || '?'] = (this.t.savedBy[p.what || '?'] || 0) + 1; this.work().done++; } else if (p.k === 'unsaved') this.t.unsaved++;
        else if (p.k === 'refused') { this.work().refused++; const k = (p.what || '?') + ':' + String(p.reason || '').slice(0, 40); this.t.refused[k] = (this.t.refused[k] || 0) + 1; if (p.what === 'gather') { this.mining = false; if (/exhausted/.test(String(p.reason))) this.moveOn = true; }
          if (['craft', 'pet', 'thief', 'cast'].includes(p.what)) { this.busy = false; this.release = null; this.nextAct = Math.max(this.nextAct, Date.now() + 3000); }
          if (p.what === 'ship' && this.role === 'sailor') { this.tries++; if (/Another ship|open, deep water|beside a pier/.test(String(p.reason)) && this.gp && this.gp.sails.length) { const k = (this.gp.sails.indexOf(this.sailSpot!) + 1) % this.gp.sails.length; this.sailSpot = this.gp.sails[k]; } }
          if (p.what === 'house' && this.role === 'houser') { this.tries++; if (!this.house && this.tries > 3) this.site = null; }   // a site taken meanwhile: give up placing (counted)
          if (p.what === 'trade' && this.role === 'trade' && this.tradeId) this.acceptAt = Date.now() + 2000;   // an offer that changed: look again
          if (['target', 'attack'].includes(p.what) && this.target) { this.avoid.set(this.target, Date.now() + 8000); this.target = 0; } }
        else if (p.k === 'pet') { if (['tamed', 'failed', 'stop', 'balked', 'unseen'].includes(p.ph)) { this.busy = false; this.nextAct = Date.now() + 1500; }
          if (p.ph === 'tamed') { this.t.tamed++; this.work().done++; const nid = this.taming; this.taming = 0; this.target = 0; if (nid) setTimeout(() => { if (this.send('pet', { op: 'release', nid })) this.t.freed++; }, 2000); } }
        else if (p.k === 'theft') { if (p.ph === 'done') { this.busy = false; if (p.ok) { this.t.stolen++; this.work().done++; } } else if (p.ph === 'stop') this.busy = false; }
        else if (p.k === 'meditate' && p.ph !== 'begin') this.busy = false;
        else if (p.k === 'spell' && p.ph === 'released') this.work().done++;   // the server let the spell go (reagents and mana taken)
        else if (p.pvp && this.role === 'pvp') { this.t.pvpBlows++; this.work().done++; }
        else if (p.k === 'death' && p.t && p.t === this.target && this.role === 'dungeon') { this.t.dungeonKills++; this.work().done++; this.target = 0; }
        else if (p.k === 'ship') { const s = p.nid && this.seen.get(p.nid); if (s && s.ship) { const { k: _k, nid: _n, ...v } = p; Object.assign(s.ship, v); }
          if (p.ph === 'placed') { this.t.shipsPlaced++; this.sailPhase = 'out'; this.tries = 0; } else if (p.ph === 'docked') { this.t.docked++; this.ship = 0; this.sailPhase = 'out'; this.tries = 0; this.nextAct = Date.now() + 8000; } }
        else if (p.k === 'house') this.onHouse(p);
        break;
      case 'error': if (p.code === 'rate_limited') this.t.rateLimited++; else this.t.errors[p.code] = (this.t.errors[p.code] || 0) + 1; break;
    }
  }

  /* walking: two intents every 100 ms, as the page sends them */
  private walk(dx: number, dy: number, run = false) {
    const inputs = [0, 1].map(() => ({ s: this.seq++, x: dx, y: dy, w: dx || dy ? 1 : 0, r: run }));
    this.send('move', { inputs });
  }
  /* greedy steering with side-steps around walls (from PR #140's hunters) */
  private steer(T: Terrain, gx: number, gy: number, reach: number): [number, number] {
    const dx = gx - this.x, dy = gy - this.y, d = Math.hypot(dx, dy); if (d <= reach) return [0, 0];
    const a = Math.atan2(dy, dx);
    for (const o of [0, .45, -.45, .9, -.9, 1.5, -1.5, Math.PI]) { const x = Math.cos(a + o), y = Math.sin(a + o); if (COL.canStand(T.world, this.x + x * .55, this.y + y * .55)) return [x, y]; }
    return [0, 0];
  }
  private wander(T: Terrain, leash: number) {
    if (this.r.next() < .05) this.dir += (this.r.next() - .5) * 2;
    if (Math.hypot(this.x - this.home.x, this.y - this.home.y) > leash) this.dir = Math.atan2(this.home.y - this.y, this.home.x - this.x) + (this.r.next() - .5);
    let x = Math.cos(this.dir), y = Math.sin(this.dir);
    if (!COL.canStand(T.world, this.x + x * .6, this.y + y * .6)) { this.dir += Math.PI * (.5 + this.r.next()); x = Math.cos(this.dir); y = Math.sin(this.dir); }
    this.walk(x, y, this.r.next() < .2);
  }

  /* one beat (100 ms): movement every beat, decisions when their time comes */
  beat(T: Terrain, now: number) {
    if (!this.ws || !this.ready) return;
    if (this.ghost) {   // a ghost walks to the shrine nearest its home and asks for a body there
      const far = !this.shrine || Math.hypot(this.shrine.x - this.x, this.shrine.y - this.y) > 150;
      if (far) {   // a ghost deep in a dungeon (or far from any shrine): back at the bound shrine after the wait, as the page's ghost-return
        if (now - this.ghostAt > 13_000 && now >= this.nextAct) { this.send('resurrect', { at: 'bound' }); this.t.boundRestores++; this.nextAct = now + 5000; } return;
      }
      if (this.gp) { if (this.goTo(T, this.shrine!.x, this.shrine!.y, 1.5)) return; }   // gameplay roles walk the distance field
      else if (this.shrine) { const [x, y] = this.steer(T, this.shrine.x, this.shrine.y, 1.5); if (x || y) { this.walk(x, y, true); return; } }
      if (now >= this.nextAct) { this.send('resurrect', { at: 'shrine' }); this.nextAct = now + 5000; } return;
    }
    switch (this.role) {
      case 'walker': this.wander(T, 60); break;
      case 'talker': this.wander(T, 12); if (now >= this.nextAct) { this.send('say', { t: this.r.pick(LINES) }); this.t.lines++; this.nextAct = now + 8000 + this.r.int(0, 12000); } break;
      case 'churner': this.wander(T, 40); break;
      case 'hunter': this.hunt(T, now); break;
      case 'miner': this.mine(T, now); break;
      case 'trader': case 'banker': this.counter(now); break;
      case 'crafter': this.craft(T, now); break;
      case 'mage': this.conjure(T, now); break;
      case 'tamer': this.tame(T, now); break;
      case 'thief': this.thieve(T, now); break;
      case 'pvp': this.fight(T, now); break;
      case 'dungeon': this.delve(T, now); break;
      case 'sailor': this.sail(T, now); break;
      case 'houser': this.dwell(T, now); break;
      case 'trade': this.swap(T, now); break;
      case 'resurrect': this.perish(T, now); break;
    }
  }
  /* ---------- gameplay roles ---------- */
  /* walk towards (x, y) along a distance field (gameplay.ts flowTo) until within reach; false once there */
  private goTo(T: Terrain, x: number, y: number, reach: number) {
    const d = Math.hypot(x - this.x, y - this.y); if (d <= reach) return false;
    const R = d < 50 ? 60 : d < 200 ? 240 : 440;   // a few sizes, so bots going the same way share one field
    const n = flowTo(T, x, y, R).next(this.x, this.y);
    if (!n) { const [sx, sy] = this.steer(T, x, y, reach); this.walk(sx, sy, d > 6); return true; }
    const dx = n.x - this.x, dy = n.y - this.y, l = Math.hypot(dx, dy) || 1; this.walk(dx / l, dy / l, d > 6); return true;
  }
  /* take everything from a creature's remains within reach (its kills; the server says whether it may) */
  private lootNear(now: number) {
    for (const [nid, s] of this.seen) if (s.kind === 'remains' && s.full && s.mon && !s.ship && (this.avoid.get(nid) || 0) < now && Math.hypot(s.x - this.x, s.y - this.y) < 2.5) {
      this.send('item', { op: 'takeall', from: nid }); this.t.loots++; this.avoid.set(nid, now + 15000); return true;
    }
    return false;
  }
  /* close in on the target and let the server swing; false when there is none (or it could not be reached in 25 s) */
  private engage(T: Terrain, now: number, pick: () => number) {
    let tg = this.target ? this.seen.get(this.target) : undefined;
    if (!tg || (this.avoid.get(this.target) || 0) > now) {
      this.target = pick(); tg = this.target ? this.seen.get(this.target) : undefined; if (!tg) { this.target = 0; return false; }
      if (!this.war) { this.send('war', { on: true }); this.war = true; } this.send('target', { nid: this.target }); this.t.engages++; this.aim = now + 25000;
    }
    if (now > this.aim) { this.avoid.set(this.target, now + 30000); this.target = 0; return false; }
    const [x, y] = this.steer(T, tg.x, tg.y, 1.2); this.walk(x, y); return true;
  }
  /* dungeon: the surface stair, then each level's stair down; whatever comes within 7 m is fought; at the bottom the strongest creature */
  private delve(T: Terrain, now: number) {
    const G = this.gp!, D = G.dungeon, p = G.pocketOf(this.x, this.y), li = D.levels.findIndex(l => l.pocket === p);
    if (li !== this.level) { if (li >= 0 && li > this.level) { this.t.levels++; this.work().done++; if (li > this.t.deepest) this.t.deepest = li; } this.level = li; this.target = 0; }
    if (this.lootNear(now)) return;
    if (p < 0 || li < 0) { if (this.war) { this.send('war', { on: false }); this.war = false; } this.goTo(T, D.entry.x, D.entry.y, 0); return; }   // walking onto the stair takes it
    const L = D.levels[li], bottom = !L.down;
    const pick = () => {
      if (bottom) { const boss = this.nearest(s => s.kind === 'creature' && !s.owner && (s.max || 0) >= 150 && G.pocketOf(s.x, s.y) === p, 40, now); if (boss) { this.t.bossFights++; return boss; } }
      return this.nearest(s => s.kind === 'creature' && !s.owner && G.pocketOf(s.x, s.y) === p, bottom ? 30 : 7, now);
    };
    if (this.engage(T, now, pick)) return;
    if (L.down) { this.goTo(T, L.down[0] + .5, L.down[1] + .5, 0); return; }
    const pk = G.pockets[p]; if (!this.fetch || Math.hypot(this.fetch.x - this.x, this.fetch.y - this.y) < 2 || this.r.next() < .002) {   // the bottom: roam it
      const q = COL.nearestStand(T.world, pk[0] + 10 + this.r.next() * (pk[2] - 20), pk[1] + 10 + this.r.next() * (pk[2] - 20), 8); this.fetch = q || { x: this.x, y: this.y }; }
    this.goTo(T, this.fetch.x, this.fetch.y, 1.5);
  }
  /* sailor: a deed from the shipwright, the ship on the water, aboard, a voyage, ashore, dry-dock; again */
  private sail(T: Terrain, now: number) {
    const G = this.gp!, spot = this.sailSpot || (this.sailSpot = G.sails[this.i % Math.max(1, G.sails.length)]);
    if (!spot) { this.wander(T, 10); return; }
    if (!this.ship) for (const [nid, s] of this.seen) if (s.ship && (s.ship.owner === this.characterId || (this.myName && s.ship.owner === this.myName))) { this.ship = nid; break; }
    if (this.aboard) {
      if (now < this.nextAct) return;
      const step = SAIL[this.sailStep] || SAIL[SAIL.length - 1];
      if (step[0] === 'leave') { this.send('ship', { op: 'leave' }); this.sailPhase = 'dock'; this.t.voyages++; } else this.send('say', { t: step[0] });
      this.sailStep = Math.min(SAIL.length - 1, this.sailStep + 1); this.nextAct = now + step[1]; return;
    }
    const sh = this.ship ? this.seen.get(this.ship) : undefined;
    if (this.ship && !sh) this.ship = 0;   // docked, sunk or out of sight
    if (sh && sh.ship) {   // to the land by her nearer plank
      const st = { kind: sh.ship.kind || 'sloop', x: sh.x, y: sh.y, f: sh.ship.f || 0 }, stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y);
      const lands = [0, 1].map(i => { const pl = SHX.plankAt(st, i); return SHX.landNear(pl[0], pl[1], SHX.BOARD_REACH - .4, stand); }).filter(Boolean) as number[][];
      const land = lands.sort((a, b) => Math.hypot(a[0] - this.x, a[1] - this.y) - Math.hypot(b[0] - this.x, b[1] - this.y))[0];
      if (land && this.goTo(T, land[0], land[1], .6)) return;
      if (now < this.nextAct) return;
      if (this.sailPhase === 'dock' && this.tries < 4) { this.send('ship', { op: 'dock', nid: this.ship }); this.tries++; this.nextAct = now + 5000; return; }
      this.sailPhase = 'out'; this.tries = 0;
      this.send('ship', { op: 'board', nid: this.ship }); this.sailStep = 0; this.nextAct = now + 3000; return;
    }
    const deed = this.pack.find(it => /^shipdeed_/.test(it.itemDef));
    if (deed) { if (this.goTo(T, spot.lx, spot.ly, .8)) return; if (now < this.nextAct) return; this.send('ship', { op: 'place', item: deed.id, x: spot.cx, y: spot.cy }); this.nextAct = now + 6000; return; }
    const bram = this.nearest(s => s.kind === 'npc' && s.name === BRAM, 12, now), bs = bram ? this.seen.get(bram)! : null;
    if (!bs) { this.goTo(T, G.shipwright.x, G.shipwright.y, 2); return; }
    if (Math.hypot(bs.x - this.x, bs.y - this.y) > 1.8) { const [x, y] = this.steer(T, bs.x, bs.y, 1.4); this.walk(x, y); return; }   // at his counter
    if (now < this.nextAct) return;
    this.send('counter', { op: 'buy', at: bram, itemDef: 'shipdeed_sloop' }); this.t.deeds++; this.nextAct = now + 6000;
  }
  /* houser: place the house from the deed, then visits: open the door, in, secure the lockbox, put the spyglass in or take it out, out, shut */
  private dwell(T: Terrain, now: number) {
    if (!this.house) {
      const deed = this.pack.find(it => it.itemDef === 'deed_cottage_timber');
      if (!deed || !this.site) { this.wander(T, 8); return; }
      if (this.goTo(T, this.site.st.x, this.site.st.y, .8) || now < this.nextAct) return;
      this.send('house', { op: 'place', deed: deed.id, x: this.site.x, y: this.site.y, side: this.site.side }); this.nextAct = now + 8000; return;
    }
    const h = this.house, door = HO.doorOf(h.plan, h.x, h.y, h.side); if (!door) { this.wander(T, 8); return; }
    const out = HO.outside(door), mid = HO.doorMid(door), inn = { x: 2 * mid[0] - out.x, y: 2 * mid[1] - out.y }, deeper = { x: inn.x + (inn.x - out.x) * 1.5, y: inn.y + (inn.y - out.y) * 1.5 };
    switch (this.visit) {
      case 0: if (this.goTo(T, out.x, out.y, .6) || now < this.nextAct) return; this.send('house', { op: 'door', id: h.id, open: true }); this.t.doors++; this.visit = 1; this.nextAct = now + 1200; return;
      case 1: { if (now < this.nextAct) return; const dx = deeper.x - this.x, dy = deeper.y - this.y, d = Math.hypot(dx, dy);
        if (d > .5 && now < this.nextAct + 8000) { this.walk(dx / d, dy / d); return; }
        this.send('house', { op: 'storage', id: h.id }); this.visit = 2; this.nextAct = now + 1500; return; }
      case 2: {
        if (now < this.nextAct) return;
        const lock = this.pack.find(it => it.itemDef === 'lockbox'), glass = this.pack.find(it => it.itemDef === 'spyglass');
        if (!this.box && lock) { this.send('house', { op: 'secure', id: h.id, item: lock.id }); this.t.secured++; this.nextAct = now + 2000; this.visit = 2; return; }
        const box = this.box, inBox = box && Array.isArray(box.in) ? box.in.find((x: any) => (x.itemDef || x.id) === 'spyglass' || x.itemDef === 'spyglass') : null;
        if (box && glass) { this.send('house', { op: 'put', id: h.id, box: box.sid || box.id, item: glass.id }); this.t.puts++; }
        else if (box && inBox) { this.send('house', { op: 'take', id: h.id, item: inBox.sid || inBox.id }); this.t.takes++; }
        this.visit = 3; this.nextAct = now + 2000; return;
      }
      case 3: if (now < this.nextAct) return; if (this.goTo(T, out.x, out.y + (out.y > mid[1] ? .6 : -.6), .5)) return;
        this.send('house', { op: 'door', id: h.id, open: false }); this.visit = 0; this.nextAct = now + 15000 + this.r.int(0, 20000); return;
    }
  }
  private onHouse(p: any) {
    if (this.role !== 'houser') return;
    if (p.op === 'add' && p.h && this.myName && p.h.owner === this.myName && !this.house) { this.house = { id: p.h.id, plan: p.h.plan, x: p.h.x, y: p.h.y, side: p.h.side }; this.t.housesPlaced++; this.visit = 0; this.nextAct = Date.now() + 2000; }
    else if (p.op === 'storage' && p.s && this.house && p.s.id === this.house.id) { const b = (p.s.boxes || [])[0]; this.box = b || null; }
  }
  /* trade: the pair's leader opens a trade with its partner; each side offers a spyglass, some bandages or a little gold; both accept
     the settled offer */
  private swap(T: Terrain, now: number) {
    if (this.acceptAt && now >= this.acceptAt && this.tradeId) { this.acceptAt = 0; this.send('trade', { op: 'accept', id: this.tradeId, rev: this.tradeRev }); return; }
    if (this.tradeId) return;
    const mate = this.nearest(s => s.kind === 'player' && s.characterId === this.partner, 25, now), m = mate ? this.seen.get(mate)! : null;
    if (!m) { if (!this.goHome(T, 1.2)) this.wander(T, 1); return; }
    if (Math.hypot(m.x - this.x, m.y - this.y) > 2.2) { const [x, y] = this.steer(T, m.x, m.y, 1.6); this.walk(x, y); return; }
    if (!this.leader || now < this.nextAct) return;
    this.send('trade', { op: 'open', nid: mate }); this.t.tradesOpened++; this.nextAct = now + 10000;
  }
  private onTrade(p: any) {
    if (this.role !== 'trade') { if (p.k === 'open' && p.id) this.send('trade', { op: 'cancel', id: p.id }); return; }
    if (p.k === 'open' || p.k === 'state') {
      this.tradeId = p.id; this.tradeRev = p.rev;
      const mine = p.mine || {}, theirs = p.theirs || {};
      if (!this.offered && !(mine.items || []).length && !mine.gold) {
        this.offered = true;
        const glass = this.pack.find(it => it.itemDef === 'spyglass'), band = this.pack.find(it => it.itemDef === 'bandage'), gold = this.pack.find(it => it.itemDef === 'gold');
        if (glass && this.r.next() < .6) this.send('trade', { op: 'add', id: p.id, item: glass.id });
        else if (band && band.qty > 1 && this.r.next() < .5) this.send('trade', { op: 'add', id: p.id, item: band.id, qty: 1 + this.r.int(0, Math.min(2, band.qty - 1)) });
        else if (gold && gold.qty >= 3) this.send('trade', { op: 'gold', id: p.id, gold: this.r.int(1, Math.min(10, gold.qty)) });
        else if (glass) this.send('trade', { op: 'add', id: p.id, item: glass.id });
      }
      const both = ((mine.items || []).length || mine.gold) && ((theirs.items || []).length || theirs.gold);
      this.acceptAt = both && !mine.ok ? Date.now() + 1800 : 0;
    } else if (p.k === 'done') { this.t.trades++; this.tradeId = 0; this.offered = false; this.acceptAt = 0; this.nextAct = Date.now() + 10000 + this.r.int(0, 15000); }
    else if (p.k === 'closed') { this.tradeId = 0; this.offered = false; this.acceptAt = 0; this.nextAct = Date.now() + 5000; }
  }
  /* resurrect: fight stronger creatures near home with no healing until dead; after the shrine, back to the body and everything off it */
  private perish(T: Terrain, now: number) {
    if (this.fetch) {
      if (this.goTo(T, this.fetch.x, this.fetch.y, 1.5)) return;
      const body = this.nearest(s => s.kind === 'remains' && !s.mon && !s.ship && !s.pile && s.owner === this.characterId, 6, now);
      if (body) { const b = this.seen.get(body)!; if (Math.hypot(b.x - this.x, b.y - this.y) > 1.8) { const [x, y] = this.steer(T, b.x, b.y, 1.2); this.walk(x, y); return; }
        if (now < this.nextAct) return; this.send('item', { op: 'takeall', from: body }); this.t.bodies++; this.avoid.set(body, now + 60000); this.nextAct = now + 1500; }
      this.fetch = null; return;
    }
    if (this.gh) { if (!this.goHome(T, 4)) this.wander(T, 4); return; }   // renouncing first
    if (Math.hypot(this.home.x - this.x, this.home.y - this.y) > 35) { this.target = 0; this.goTo(T, this.home.x, this.home.y, 6); return; }
    if (this.engage(T, now, () => this.nearest(s => s.kind === 'creature' && !s.owner, 25, now))) return;
    this.wander(T, 15);
  }
  /* thieves and PvP fighters renounce the Greenhand standing (say the line twice), once, as a player would */
  private renounce() {
    if (!this.gh || this.renouncing || !RENOUNCES.includes(this.role) || !this.ready) return;
    this.renouncing = true;
    const say = () => this.send('say', { t: RENOUNCE_LINE });
    setTimeout(() => { say(); setTimeout(() => { if (say()) this.t.renounced++; }, 1300); }, 400 + this.r.int(0, 600));
  }
  private goHome(T: Terrain, reach: number) { const d = Math.hypot(this.home.x - this.x, this.home.y - this.y); if (d <= reach) return false; const [x, y] = this.steer(T, this.home.x, this.home.y, reach * .6); this.walk(x, y, d > 25); return true; }
  private nearest(pred: (s: Seen, nid: number) => boolean, within: number, now: number) {
    let best = 0, bd = within; for (const [nid, s] of this.seen) { if ((this.avoid.get(nid) || 0) > now || !pred(s, nid)) continue; const d = Math.hypot(s.x - this.x, s.y - this.y); if (d < bd) { bd = d; best = nid; } }
    return best;
  }
  /* crafter: at its bench, lockboxes three at a time, dropped beside it afterwards; standing still while the work runs (moving would end it) */
  private craft(T: Terrain, now: number) {
    if (this.busy && now < this.busyUntil) return;
    if (this.goHome(T, .9)) { this.busy = false; return; }
    if (now < this.nextAct) return;
    const box = this.pack.find(it => it.itemDef === 'lockbox');   // what it made goes on the ground (the pack would grow too heavy)
    if (box) { this.send('item', { op: 'drop', item: box.id, qty: 1 }); this.nextAct = now + 700; return; }
    this.send('craft', { op: 'make', rid: 'lockbox', n: 3 }); this.t.crafts++; this.busy = true; this.busyUntil = now + 30000; this.nextAct = now + 4000;
  }
  /* mage: Arcane Arrow at the nearest creature from up to 7 m, Lesser Mend on itself when hurt, meditation when the mana runs low */
  private conjure(T: Terrain, now: number) {
    if (this.release) { if (now >= this.release.at) { const r = this.release; this.release = null; if (this.send('cast', { op: 'release', nid: r.nid })) this.t.casts++; this.nextAct = now + 1200; } return; }
    if (this.busy && now < this.busyUntil) return; this.busy = false;
    if (now < this.nextAct) { const tg = this.target && this.seen.get(this.target); if (tg) { const [x, y] = this.steer(T, tg.x, tg.y, 6); if (x || y) this.walk(x, y); } return; }
    if (this.mana < 6) { this.send('cast', { op: 'meditate' }); this.t.meditations++; this.busy = true; this.busyUntil = now + 15000; return; }
    if (this.hpMax && this.hp < this.hpMax * .6 && this.nid) { this.send('cast', { op: 'prep', spell: 'magery.04' }); this.release = { at: now + 800, spell: 'magery.04', nid: this.nid }; return; }
    if (!this.target || !this.seen.has(this.target)) this.target = this.nearest(s => s.kind === 'creature' && !s.owner, 25, now);
    const tg = this.target && this.seen.get(this.target);
    if (!tg) { this.wander(T, 30); return; }
    const d = Math.hypot(tg.x - this.x, tg.y - this.y);
    if (d > 7) { const [x, y] = this.steer(T, tg.x, tg.y, 6); this.walk(x, y); return; }
    this.send('cast', { op: 'prep', spell: 'magery.05' }); this.release = { at: now + 800, spell: 'magery.05', nid: this.target };
  }
  /* tamer: the nearest wild rat, hare or deer within 25 m; tame from 2 m, standing still; a tamed pet is let go two seconds later */
  private tame(T: Terrain, now: number) {
    if (this.busy && now < this.busyUntil) return; this.busy = false;
    if (now < this.nextAct) return;
    if (!this.target || !this.seen.has(this.target)) this.target = this.nearest(s => s.kind === 'creature' && !s.owner && TAMABLE.has(String(s.type)), 25, now);
    const tg = this.target && this.seen.get(this.target);
    if (!tg) { if (!this.goHome(T, 8)) this.wander(T, 25); return; }
    const d = Math.hypot(tg.x - this.x, tg.y - this.y);
    if (d > 2) { const [x, y] = this.steer(T, tg.x, tg.y, 1.6); this.walk(x, y); return; }
    this.send('pet', { op: 'tame', nid: this.target }); this.t.tames++; this.taming = this.target; this.avoid.set(this.target, now + 20000); this.busy = true; this.busyUntil = now + 15000;
  }
  /* thief: in the thieves' corner, snoops on another thief (or a PvP fighter) within reach, then steals from it 1.2 s later */
  private thieve(T: Terrain, now: number) {
    if (this.busy && now < this.busyUntil) return; this.busy = false;
    if (now < this.nextAct || this.gh) { if (!this.goHome(T, 3)) this.wander(T, 3); return; }
    const mark = this.nearest(s => s.kind === 'player' && !!s.characterId && !!this.marks && this.marks.has(s.characterId), 20, now);
    if (!mark) { if (!this.goHome(T, 3)) this.wander(T, 3); return; }
    const m = this.seen.get(mark)!, d = Math.hypot(m.x - this.x, m.y - this.y);
    if (d > 1.1) { const [x, y] = this.steer(T, m.x, m.y, .8); this.walk(x, y); return; }
    this.send('thief', { op: 'snoop', nid: mark }); this.t.snoops++;
    this.busy = true; this.busyUntil = now + 6000; this.nextAct = now + 11000 + this.r.int(0, 4000); this.avoid.set(mark, now + 30000);
    setTimeout(() => { if (this.send('thief', { op: 'steal', nid: mark })) this.t.steals++; }, 1200);
  }
  /* PvP: war mode on the nearest bot of the other side in the field, a bandage when hurt; after a death, back from the shrine */
  private fight(T: Terrain, now: number) {
    if (this.gh) { if (!this.goHome(T, 6)) this.wander(T, 6); return; }
    if (this.hpMax && this.hp < this.hpMax * .5 && now >= this.nextHeal) {
      const band = this.pack.find(it => it.itemDef === 'bandage'); if (band) { this.send('item', { op: 'use', item: band.id }); this.t.bandages++; } this.nextHeal = now + 8000;
    }
    if (Math.hypot(this.home.x - this.x, this.home.y - this.y) > 40) { this.target = 0; this.goHome(T, 8); return; }
    let tg = this.target ? this.seen.get(this.target) : undefined;
    if (!tg) {
      this.target = this.nearest(s => s.kind === 'player' && !!s.characterId && !!this.foes && this.foes.has(s.characterId), 30, now); tg = this.target ? this.seen.get(this.target) : undefined;
      if (tg) { if (!this.war) { this.send('war', { on: true }); this.war = true; } this.send('target', { nid: this.target }); this.t.pvpEngages++; }
    }
    if (tg) { const [x, y] = this.steer(T, tg.x, tg.y, 1.2); this.walk(x, y); } else if (!this.goHome(T, 6)) this.wander(T, 8);
  }
  private hunt(T: Terrain, now: number) {
    /* a remains of its own within reach: take everything (the server says if it may) */
    for (const [nid, s] of this.seen) if (s.kind === 'remains' && s.full && (this.avoid.get(nid) || 0) < now && Math.hypot(s.x - this.x, s.y - this.y) < 2.5) {
      this.send('item', { op: 'takeall', from: nid }); this.t.loots++; this.avoid.set(nid, now + 15000); break;
    }
    let tgt = this.target ? this.seen.get(this.target) : undefined;
    if (!tgt || tgt.kind !== 'creature' || (this.avoid.get(this.target) || 0) > now) {
      let best = 0, bd = 25; for (const [nid, s] of this.seen) { if (s.kind !== 'creature' || (this.avoid.get(nid) || 0) > now) continue; const d = Math.hypot(s.x - this.x, s.y - this.y); if (d < bd) { bd = d; best = nid; } }
      this.target = best; tgt = best ? this.seen.get(best) : undefined;
      if (best) { if (!this.war) { this.send('war', { on: true }); this.war = true; } this.send('target', { nid: best }); this.t.engages++; this.nextAct = now + 20000; }
    }
    if (tgt) {
      if (now > this.nextAct) { this.avoid.set(this.target, now + 30000); this.target = 0; return; }   // could not reach it in 20 s: leave it for a while
      const [x, y] = this.steer(T, tgt.x, tgt.y, 1.2); this.walk(x, y);
    } else this.wander(T, 30);
  }
  private mine(T: Terrain, now: number) {
    if (this.moveOn && this.faces.length > 1) {   // an emptied face: on to the next one near the Quay (another miner may be there too)
      this.moveOn = false; const k = (this.faces.findIndex(f => f.tx === this.home.face!.tx && f.ty === this.home.face!.ty) + 1 + this.r.int(0, 2)) % this.faces.length;
      const f = this.faces[k]; this.home = { x: f.x, y: f.y, face: { tx: f.tx, ty: f.ty } };
    }
    const f = this.home.face!;
    const d = Math.hypot(this.home.x - this.x, this.home.y - this.y);
    if (d > .8) { const [x, y] = this.steer(T, this.home.x, this.home.y, .5); this.walk(x, y); return; }
    if (this.mining || now < this.nextAct) return;
    const ore = this.pack.filter(it => /ore/.test(it.itemDef));
    if (ore.length && this.r.next() < .3) { const it = ore[0]; this.send('item', { op: 'drop', item: it.id, qty: Math.min(it.qty, 5) }); this.nextAct = now + 1500; return; }
    this.send('gather', { op: 'start', x: f.tx, y: f.ty }); this.mining = true; this.nextAct = now + 4000 + this.r.int(0, 3000);
  }
  private counter(now: number) {
    if (now < this.nextAct || !this.keeper) return;
    this.nextAct = now + 2500 + this.r.int(0, 3500);
    const at = this.keeper, band = this.pack.find(it => it.itemDef === 'bandage'), gold = this.pack.find(it => it.itemDef === 'gold');
    if (this.role === 'trader') {
      if (!band || this.r.next() < .5) { this.send('counter', { op: 'buy', at, itemDef: 'bandage', qty: this.r.int(1, 3) }); this.t.buys++; }
      else { this.send('counter', { op: 'sell', at, item: band.id, qty: Math.max(1, Math.min(band.qty || 1, 5)) }); this.t.sells++; }   // GP-01: bandages sell by the lot (2 or more)
    } else {
      const x = this.r.next();
      if (x < .35 && band) { this.send('counter', { op: 'deposit', at, item: band.id }); this.t.deposits++; }
      else if (x < .5 && gold && gold.qty > 50) { this.send('counter', { op: 'depositgold', at }); this.t.deposits++; }
      else if (this.bank.length) { const it = this.r.pick(this.bank); this.send('counter', { op: 'withdraw', at, item: it.id }); this.t.withdrawals++; }
      else this.send('counter', { op: 'open', at });
    }
  }
}

/* ---------- the population ---------- */
export interface PopulationOptions { seed: number; mix?: Record<Role, number>; churnSeconds?: [number, number]; log?: (s: string) => void }
/* each role's three starting skills (creation spends 100 points) and stats */
const KIT: Record<Role, { skills: [string, number][]; stats?: [number, number, number] }> = {
  walker: { skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]] }, hunter: { skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]] },
  trader: { skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]] }, banker: { skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]] },
  talker: { skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]] }, churner: { skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]] },
  miner: { skills: [['mining', 50], ['tactics', 30], ['healing', 20]] },
  crafter: { skills: [['tinkering', 50], ['blacksmithy', 30], ['mining', 20]] },
  mage: { skills: [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], stats: [20, 10, 50] },
  tamer: { skills: [['animaltaming', 50], ['animallore', 30], ['healing', 20]], stats: [35, 20, 25] },
  thief: { skills: [['stealing', 50], ['snooping', 30], ['hiding', 20]], stats: [30, 40, 10] },
  pvp: { skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]] },
  dungeon: { skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], stats: [50, 20, 10] }, resurrect: { skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]] },
  sailor: { skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]] }, houser: { skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]] },
  trade: { skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]] },
};
/* tools of the trade, put in the pack before a character's first login (as the integrity tests seed rows); a character played
   again from an earlier run is topped up to the same stake */
const TOOLS: Partial<Record<Role, [string, number][]>> = {
  miner: [['pickaxe', 1]], trader: [['bandage', 10], ['gold', 400]], banker: [['bandage', 10], ['gold', 400]],
  crafter: [['tongs', 1], ['ironbar', 25], ['pine', 25], ['strap', 12]],
  mage: [['black_pearl', 80], ['nightshade', 80], ['garlic', 40], ['ginseng', 40], ['spider_silk', 40]],
  thief: [['gold', 150], ['bandage', 5]], pvp: [['bandage', 30]],
  dungeon: [['bandage', 20]], sailor: [['gold', 7600]],   // a sloop deed is 7,500 at the shipwright
  houser: [['lockbox', 1], ['spyglass', 1]], trade: [['spyglass', 1], ['bandage', 6], ['gold', 200]],   // the houser's deed: make() (only without a house)
};
export class Population {
  bots: Bot[] = []; t = newTally(); private timer: NodeJS.Timeout | null = null; private stopped = false; private later = new Set<NodeJS.Timeout>(); private P = places();
  /* PvP sides (groups of four, two a side, by order of arrival) and the thieves' marks: characters that renounce the Greenhand standing */
  private pvpSide = new Map<string, number>(); private marks = new Set<string>();
  /* gameplay roles: the house sites (read once, after the realm's standing houses); the trade bot waiting for a partner */
  private patient = false;   // grow (a ramp) retries a creation the server's rate limit refused; a storm counts it
  private sites: Promise<HouseSite[]> | null = null; private lone: Bot | null = null; private housers = 0;
  constructor(public target: Target, public o: PopulationOptions) {}
  characterIds() { return this.bots.map(b => b.characterId); }

  /* make bot i: a session, a character through the real API (or this bot's character from an earlier run on a hosted realm),
     then (before it logs in) its place and its tools */
  private async make(i: number): Promise<Bot> {
    const role = roleOf(i, this.o.mix), r = rng(this.o.seed * 7919 + i), tg = this.target, P = this.P, H = tg.headers || {};
    const s = await tg.newSession(i, role); const cookie = `${tg.cookie || 'sf_session'}=${s.token}`;
    let id: string | null = null;
    if (tg.reuse && s.accountId) { const q = await tg.db.query(`select id from game.characters where account_id = $1 and realm_id = $2 and deleted_at is null order by created_at limit 1`, [s.accountId, REALM]); id = q.rows[0]?.id || null; }
    if (!id) {
      const name = 'Pop' + crypto.randomBytes(5).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]).slice(0, 9);
      const look = { body: i % 2 ? 'female' : 'male', skinTone: 'light', hairStyle: 'short', hairColor: 'darkbrown', facialHairStyle: 'none', facialHairColor: 'darkbrown', clothingColor: 'oatmeal', cloak: 'teal' };
      const k = KIT[role], [str, dex, int] = k.stats || [45, 25, 10];
      let t0 = Date.now(), res: Response;
      for (let tries = 0; ; tries++) {   // a ramp (never a storm) waits out the server's 60 creations a minute per address (characters/routes.ts) instead of failing
        t0 = Date.now();
        res = await fetch(tg.base + RT, { method: 'POST', headers: { ...H, 'content-type': 'application/json', origin: tg.origin || tg.base, 'x-shardfall': '1', 'x-csrf-token': s.csrf, cookie },
          body: JSON.stringify({ name, look, str, dex, int, skills: k.skills, town: 'quay' }) });
        if (res.status !== 429 || !this.patient || tries >= 8 || this.stopped) break;
        await res.arrayBuffer().catch(() => null); await sleep(10_000);
      }
      const j: any = await res.json().catch(() => ({})); if (res.status !== 201) { this.t.errors['create_' + res.status] = (this.t.errors['create_' + res.status] || 0) + 1; throw new Error(`character creation for bot ${i} (${role}): ${res.status} ${JSON.stringify(j).slice(0, 300)}`); }
      this.t.createMs.push(Date.now() - t0);
      id = j.character.id as string;
    }
    let home: Bot['home'] = { x: P.quay.x, y: P.quay.y }; let house: any = null, site: HouseSite | null = null;
    const near = (p: XY, j = 1) => COL.nearestStand(P.T.world, p.x + r.int(-j, j), p.y + r.int(-j, j), 6) || p;
    if (role === 'hunter' || role === 'mage') { const h = P.hunts[(i + (role === 'mage' ? 3 : 0)) % P.hunts.length]; const st = COL.nearestStand(P.T.world, h.x + r.int(-14, 14), h.y + r.int(-14, 14), 10) || COL.nearestStand(P.T.world, h.x, h.y, 24)!; home = { x: st.x, y: st.y }; }
    else if (role === 'miner') { if (!P.faces.length) throw new Error('no rock face near the Quay'); const f = P.faces[i % P.faces.length]; home = { x: f.x, y: f.y, face: { tx: f.tx, ty: f.ty } }; }
    else if (role === 'trader') home = { x: P.shop.x + r.int(-1, 1) * .4, y: P.shop.y };
    else if (role === 'banker') home = { x: P.bank.x + r.int(-1, 1) * .4, y: P.bank.y };
    else if (role === 'crafter') { if (!P.benches.length) throw new Error('no bench near the Quay'); home = P.benches[i % P.benches.length]; }
    else if (role === 'tamer') { if (!P.tames.length) throw new Error('no rats or hares near the Quay'); home = near(P.tames[i % P.tames.length], 6); }
    else if (role === 'thief') home = near(P.corner, 2);
    else if (role === 'pvp') home = near(P.arena, 4);
    else if (role === 'dungeon') home = near(P.gp.dungeon.stand, 1);
    else if (role === 'resurrect') { const g = P.gp.graves.length ? P.gp.graves[i % P.gp.graves.length] : P.hunts[i % P.hunts.length]; home = near(g, 4); }
    else if (role === 'sailor') { const sp = P.gp.sails[i % Math.max(1, P.gp.sails.length)]; if (!sp) throw new Error('no shore for a sloop near the shipwright'); home = { x: sp.lx, y: sp.ly }; }
    else if (role === 'trade') home = { x: P.bank.x + (i % 2 ? .7 : -.7), y: P.bank.y + .6 };
    else if (role === 'houser') {   // its own house (an earlier run's), else a site of its own with a deed
      house = (await tg.db.query(`select id::text, plan, x, y, side from game.houses where owner_id = $1 and realm_id = $2 limit 1`, [id, REALM])).rows[0] || null;
      if (!house) { const owns = s.accountId ? (await tg.db.query(`select count(*)::int as n from game.houses where account_id = $1`, [s.accountId])).rows[0].n : 0;
        if (!owns) { const list = await (this.sites || (this.sites = houseSites(P.T, tg.db, REALM, P.quay, 24))); site = list[this.housers++ % Math.max(1, list.length)] || null; } }
      if (house) { const d = HO.doorOf(house.plan, house.x, house.y, house.side); const o = d ? HO.outside(d) : { x: house.x, y: house.y - 2 }; home = { x: o.x, y: o.y + 1 }; }
      else if (site) home = { x: site.st.x, y: site.st.y };
    }
    else { const st = COL.nearestStand(P.T.world, P.quay.x + r.int(-20, 20), P.quay.y + r.int(-20, 20), 8); if (st) home = { x: st.x, y: st.y }; }
    const at = COL.nearestStand(P.T.world, home.x, home.y, 3) || home;
    await tg.db.query('update game.characters set position = $2 where id = $1', [id, JSON.stringify({ map: REALM, town: 'quay', x: at.x, y: at.y })]);
    /* one stack per tool: an existing pack stack (the starter kit's, or what an earlier run left) is topped up to the stake, else a new
       stack goes in at its own position */
    let pos = 80;
    const tools = [...(TOOLS[role] || [])]; if (role === 'houser' && site) tools.push([HO.deedId(site.plan), 1]);
    for (const [def, qty] of tools) {
      pos++;
      const was = (await tg.db.query(`select id, qty from game.items where character_id = $1 and container = 'pack' and item_def = $2 order by position limit 1`, [id, def])).rows[0];
      if (was) await tg.db.query(`update game.items set qty = greatest(qty, $2) where id = $1`, [was.id, qty]);
      else await tg.db.query(`insert into game.items (character_id, container, slot, position, item_def, qty, props) values ($1, 'pack', null, $2, $3, $4, '{}')`, [id, pos, def, qty]);
      const added = was ? Math.max(0, qty - Number(was.qty)) : qty;
      if (!added) continue;
      this.t.seeded[def] = (this.t.seeded[def] || 0) + added;
      /* gold put in a pack is a source in the economy journal (MP-02-04), so the run's gold audit stays exact holder by holder */
      if (def === 'gold') await tg.db.query(`insert into game.econ_journal (tx_id, realm_id, at, op, actor, category, gold, moves) values (gen_random_uuid(), $1, now(), 'loadbot.seed', $2::uuid, 'loadbot', $3::bigint, jsonb_build_object($4::text, $3::bigint))`, [REALM, id, added, id]);
    }
    const b = new Bot(i, role, id!, cookie, tg.base, r, this.t, home); b.headers = H; b.origin = tg.origin || ''; b.rel = tg.release || null; b.shrine = (P.T.shrines || []).map((x: any) => ({ x: x.x + .5, y: x.y + .5 })).sort((p, q) => Math.hypot(p.x - home.x, p.y - home.y) - Math.hypot(q.x - home.x, q.y - home.y))[0] || P.quay;
    if (role === 'miner') b.faces = P.faces;
    if (role === 'pvp') { const k = [...this.pvpSide.keys()].length; this.pvpSide.set(id!, Math.floor(k / 4) * 2 + (k % 2)); b.foes = new Set(); }
    if (role === 'thief' || role === 'pvp') { this.marks.add(id!); }
    if (role === 'thief') b.marks = this.marks;
    if (['dungeon', 'sailor', 'houser', 'trade', 'resurrect'].includes(role)) b.gp = P.gp;
    if (role === 'houser') { b.house = house ? { id: house.id, plan: house.plan, x: house.x, y: house.y, side: house.side } : null; b.site = site; }
    if (role === 'trade') { if (this.lone) { b.partner = this.lone.characterId; this.lone.partner = id!; this.lone.leader = true; this.lone = null; } else this.lone = b; }
    return b;
  }
  /* the other side of each PvP fighter's group, recomputed as fighters join */
  private sides() { for (const b of this.bots) if (b.role === 'pvp') { const me = this.pvpSide.get(b.characterId)!; b.foes = new Set([...this.pvpSide].filter(([, s]) => (s >> 1) === (me >> 1) && s !== me).map(([c]) => c)); } }

  /* grow to n bots (created and connected in small batches so the server sees logins as a ramp, not a wall) */
  async grow(n: number, batch = 10) {
    this.patient = true;
    while (this.bots.length < n) {
      const k = Math.min(batch, n - this.bots.length), start = this.bots.length;
      const made = await Promise.all(Array.from({ length: k }, (_, j) => this.make(start + j)));
      const ok = await Promise.all(made.map(b => b.connect()));
      made.forEach((b, j) => { if (!ok[j]) this.t.errors['no_welcome'] = (this.t.errors['no_welcome'] || 0) + 1; this.bots.push(b); });
      this.churnAt(made);
    }
    this.sides();
    if (!this.timer) this.start();
  }
  /* login storm (PL-04): every character made at once, then every bot connects at once. A failed creation or a bot never welcomed is
     counted (create_<status>, no_welcome), not thrown: the runner judges the storm by them and by the login times */
  async storm(n: number) {
    this.patient = false;
    const k = n - this.bots.length, start = this.bots.length;
    const made = (await Promise.allSettled(Array.from({ length: k }, (_, j) => this.make(start + j)))).flatMap(x => x.status === 'fulfilled' ? [x.value] : []);
    const ok = await Promise.all(made.map(b => b.connect()));
    made.forEach((b, j) => { if (!ok[j]) this.t.errors['no_welcome'] = (this.t.errors['no_welcome'] || 0) + 1; this.bots.push(b); });
    this.churnAt(made); this.sides();
    if (!this.timer) this.start();
    return { asked: k, made: made.length, welcomed: ok.filter(Boolean).length };
  }
  private churnAt(made: Bot[]) {
    const [lo, hi] = this.o.churnSeconds || [60, 120];
    for (const b of made) if (b.role === 'churner') b.nextChurn = Date.now() + 1000 * (lo + b.r.next() * (hi - lo));
  }
  private start() {
    this.timer = setInterval(() => {
      const now = Date.now(), T = this.P.T;
      for (const b of this.bots) {
        b.beat(T, now);
        if (b.role === 'churner' && b.ready && now >= b.nextChurn) this.churn(b);
      }
    }, 100);
  }
  private churn(b: Bot) {
    const [lo, hi] = this.o.churnSeconds || [60, 120];
    b.nextChurn = Date.now() + 1000 * (lo + b.r.next() * (hi - lo));
    b.leave(); this.t.reconnects++;
    const t = setTimeout(() => { this.later.delete(t); if (this.stopped) return; b.connect().then(ok => { if (!ok && !this.stopped) this.t.errors['churn_no_welcome'] = (this.t.errors['churn_no_welcome'] || 0) + 1; }); }, 1500 + b.r.int(0, 2000));
    this.later.add(t);
  }
  connected() { return this.bots.filter(b => b.ready).length; }
  /* the bots that must be on at any moment: all but churners, who are between logins a few seconds every minute or two (QA audit LV04) */
  /* after the run (the audit): every bot's character logs in again and is welcomed with its inventory; the bots leave again at once */
  async reload(batch = 20) {
    let ok = 0; const bad: string[] = [];
    for (let k = 0; k < this.bots.length; k += batch) {
      const part = this.bots.slice(k, k + batch);
      const r = await Promise.all(part.map(async b => { b.invAt = 0; const w = await b.connect(); const t0 = Date.now(); while (w && !b.invAt && Date.now() - t0 < 8000) await sleep(50); const got = w && !!b.invAt; b.leave(); return got; }));
      r.forEach((w, j) => { if (w) ok++; else bad.push(part[j].characterId); });
    }
    await sleep(300);
    return { of: this.bots.length, ok, failed: bad.length, bad: bad.slice(0, 10) };
  }
  steady() { const s = this.bots.filter(b => b.role !== 'churner'); return { on: s.filter(b => b.ready).length, of: s.length }; }
  roles() { const o: Record<string, number> = {}; for (const b of this.bots) o[b.role] = (o[b.role] || 0) + 1; return o; }
  async stop() { this.stopped = true; for (const t of this.later) clearTimeout(t); this.later.clear(); if (this.timer) clearInterval(this.timer); this.timer = null; for (const b of this.bots) b.leave(); await sleep(300); }
}
