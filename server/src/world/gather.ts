/* MP-04-05 resource nodes and MP-05-04 gathering online — mining, lumberjacking, foraging and fishing are the server's.
   The rules are the offline game's (src/game.js startGather / finishStroke / finishGather / startSurvey, src/rules.js): this
   file holds the state the game keeps in RES and the few lines of game.js that decide a stroke, with the server's random stream.
     · Where a node is and its grade come from the game itself: server/data/resources.bin.gz (one byte per tile, kind | grade << 2,
       exported by tools/export-world.py from src/online.js onResourceSource), with the dungeon levels that roll their rock faces
       from their own table (SF.DUNGEON_ORE). Fishing is any water tile within reach (grade 0 near the Quay, else 1).
     · A node is made the first time anyone works it (game.js newNode): its stock from its region (SF.REGIONS[grade].stock, a
       dungeon level's own stock, 6-11 for forage) and, for a rock face or a tree, one specialty rolled from its table. Every
       stroke that yields takes one; at 0 it is exhausted until its refill time (SF.REGIONS[grade].refill, 300 s for forage), then
       the next touch makes a new generation with a new specialty. Nodes are shared by everyone in the realm (contention): two
       miners at one face empty it together, and whoever finds it empty is told so.
     · A generation number is unique within a realm (genSeq), so a survey of one generation never names the next one's seam.
     · Ground banks (SF.BANK, docs/design/GROUND_BANKS.md): on top of its own stock every rock face, tree and stretch of water draws on
       the one shared bank of its 8 m square and kind; a dry square refuses with SF.bankDry until its timer (started by the first take
       of the cycle, hastened on busy ground like a node's refill) brings it back full. Forage and townsfolk draw on no bank.
     · The realm's nodes are a WorldSystem (key 'resources'): saved with the world, restored after a restart; the time the server
       was down counts toward a refill (the world went on). At most NODES.keep nodes are kept; past that the least recently used
       untouched-since-long ones are forgotten (they come back full, as a fresh generation).
   Pure apart from the state it is given: no I/O after loading, no timers; the caller owns time and randomness. */
import type { QuestData } from './quests';
import fs = require('node:fs');
import path = require('node:path');
import zlib = require('node:zlib');
import crypto = require('node:crypto');
import type { FixtureData } from './fixtures';
import type { SummonData } from './summons';
import type { WorldSystem } from './living';
import type { Inn } from './logout';
import type { WatchData } from './watch';
import type { VoyageData } from './voyages';
import DS = require('../../../shared/deepsea');   // UOR-6d deep-sea fishing (docs/design/WEATHER_AND_DEEP_SEA.md)
import { Crowd } from './regrowth';   // busy ground regrows faster (docs/server/GATHERING.md "Busy ground")

export const GATHER = { reach: 2, fishReach: 8, slack: .35, again: .15, still: .5, surveyTime: 2 };
export const NODES = { keep: 30_000, forageRefill: 300 };
export const KIND = ['', 'mining', 'lumberjacking', 'forage'] as const;
export const EXHAUSTED = 'This is exhausted for now.';
export type Skill = 'mining' | 'lumberjacking' | 'forage' | 'fishing';
const TOOL: Record<string, string> = { lumberjacking: 'hatchet', mining: 'pickaxe', fishing: 'rod' };

export interface ResourceData {
  world: string; W: number; H: number; layer: Uint8Array; nodes: number;
  levels: [number, number, number, string][]; forage: Record<string, string>; water: number; fishing: { x: number; y: number; r: number };
  stations: [string, number, number][];   // MP-05-05: the crafting stations (server/src/world/craft.ts)
  chests: [number, number, number, number, number][];   // MP-05-09b: [x, y, tier, trapMin, mimic] (server/src/world/chests.ts)
  devices: { CH: number; CF: number; FP?: number; TR?: number; levers: [number, number, string][]; walls: [string, number, number][] };
  fixtures: FixtureData;   // MP-05-09d: hoards, tombs, shrines, cages, bowls (server/src/world/fixtures.ts)
  pockets: [number, number, number, string][];   // MP-05-06b: every dungeon level (LEVELS), where no rune takes a mark (travel.ts)
  summons: SummonData;     // MP-05-09e: where the bosses' summons appear (server/src/world/summons.ts)
  quests?: QuestData | null;   // MP-05-10: the optional quests (server/src/world/quests.ts)
  wades: [number, number, number, number][];   // MP-05-09g: Wyrmhold's blood channels, [x0, y0, x1, y1]: they slow a wader (shared/movement.js)
  watch: WatchData | null;   // MP-04-03: the guards' posts and the guarded towns' jurisdictions (watch.ts)
  inns: Inn[];   // D-05: the inside of every inn's walls, where a character out of combat logs out at once (logout.ts)
  banner?: { stones: { side: string; x: number; y: number; sect?: number }[]; plinths: { side: string; x: number; y: number; sect?: number }[]; pedestals: { town: string; x: number; y: number; sect?: number }[]; forts: { side: string; n: string; box: number[]; gate: number[] }[] } | null;   // BW-02: the banner war's places (src/banner.js)
  voyages?: VoyageData | null;   // UOR-1e: the boat and ferry routes and the public moongates (voyages.ts)
}
export function loadResources(repoRoot: string, worldHash?: string): ResourceData {
  const dir = path.join(repoRoot, 'server', 'data');
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'resources.json'), 'utf8'));
  if (worldHash && m.world !== worldHash) throw new Error(`resources.json was exported for world ${m.world}, the terrain is ${worldHash} — run python3 tools/export-world.py`);
  const layer = new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(dir, 'resources.bin.gz'))));
  if (crypto.createHash('sha256').update(layer).digest('hex') !== m.sha256 || layer.length !== m.W * m.H) throw new Error('server/data/resources.bin.gz does not match resources.json — run python3 tools/export-world.py');
  return { world: m.world, W: m.W, H: m.H, layer, nodes: m.nodes, levels: m.levels || [], forage: m.forage || {}, water: m.water, fishing: m.fishing, stations: m.stations || [],
    chests: m.chests || [], devices: m.devices || { CH: -1, CF: -1, levers: [], walls: [] }, fixtures: m.fixtures || { list: [], levels: {}, goods: [], rare: [], thanks: [] }, pockets: m.pockets || [],
    summons: m.summons || { risen: [], altar: null, pools: [] }, wades: m.wades || [], quests: m.quests || null, inns: m.inns || [], watch: m.watch || null, voyages: m.voyages || null, banner: m.banner || null };
}

/* game.js hash(x, y): the forage stock of a tile */
export function hashXY(x: number, y: number) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; }

export interface Spot { skill: Skill; tier: number; x: number; y: number; tile: number }
/* what can be gathered at a tile: a node from the layer, or fishing water (tile is the terrain's, for what a forage ground gives) */
export function spotAt(R: ResourceData, tileAt: (x: number, y: number) => number, x: number, y: number, fish: boolean): Spot | null {
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) return null;
  if (x >= 0 && y >= 0 && x < R.W && y < R.H) { const b = R.layer[y * R.W + x]; if (b & 3) return { skill: KIND[b & 3] as Skill, tier: (b >> 2) & 3, x, y, tile: tileAt(x, y) }; }
  if (fish && tileAt(x, y) === R.water) {   // UOR-6d: deep water (no land within DS.DEEP_R, outside the dungeon levels) is the third grade (src/deepsea.js dsDeep)
    const deep = !(R.pockets || []).some(p => x >= p[0] && y >= p[1] && x < p[0] + p[2] && y < p[1] + p[2]) && DS.deep(tileAt, R.water, x, y);
    return { skill: 'fishing', tier: deep ? DS.TIER : Math.hypot(x - R.fishing.x, y - R.fishing.y) < R.fishing.r ? 0 : 1, x, y, tile: R.water };
  }
  return null;
}
export const reachOf = (s: Spot) => s.skill === 'fishing' ? GATHER.fishReach : GATHER.reach;

export interface NodeState { gen: number; n: number; max: number; t: number; spec?: string }
export interface BankState { n: number; max: number; t: number }
export const banked = (s: Spot) => s.skill === 'mining' || s.skill === 'lumberjacking' || s.skill === 'fishing';

/* one realm's nodes (game.js RES) */
export class Nodes {
  readonly map = new Map<number, NodeState>();
  readonly banks = new Map<number, BankState>();   // SF.bankKey → the square's shared bank (only squares worked this cycle)
  genSeq = 0;
  readonly crowd: Crowd;   // who gathers where: a node on busy ground refills sooner (regrowth.ts)
  constructor(private R: ResourceData, private SF: any) { this.crowd = new Crowd(R, SF); }
  private zoneAt(x: number, y: number) { for (const L of this.R.levels) if (x >= L[0] && x < L[0] + L[2] && y >= L[1] && y < L[1] + L[2]) return L[3]; return null; }
  refillOf(s: Spot) { return s.skill === 'forage' ? NODES.forageRefill : this.SF.REGIONS[s.tier].refill; }
  /* the refill time of a node that runs dry now: its region's, hastened when many gatherers work the ground around it (regrowth.ts) */
  refillNow(s: Spot, now: number) { return this.crowd.refill(s, this.refillOf(s), now); }
  /* game.js newNode */
  private fresh(s: Spot, rng: () => number): NodeState {
    const SF = this.SF, gen = ++this.genSeq;
    if (s.skill === 'mining' || s.skill === 'lumberjacking') {
      const reg = SF.REGIONS[s.tier], zone = s.skill === 'mining' ? this.zoneAt(s.x, s.y) : null, dt = zone ? SF.DUNGEON_ORE[zone] : null;
      const tab = dt ? dt.ore : s.skill === 'mining' ? reg.ore : reg.wood, n = dt ? dt.stock : reg.stock;
      return { gen, n, max: n, t: 0, spec: SF.rollTable(tab, rng) };
    }
    const n = 6 + (hashXY(s.x, s.y) % 6); return { gen, n, max: n, t: 0 };
  }
  /* game.js nodeStock: the node as it is now, made or renewed if its time has come */
  stock(s: Spot, now: number, rng: () => number): NodeState {
    const k = s.y * this.R.W + s.x; let o = this.map.get(k);
    if (o && o.n <= 0 && now > o.t) o = undefined;
    if (!o) o = this.fresh(s, rng);
    this.map.delete(k); this.map.set(k, o);   // most recently used last
    if (this.map.size > NODES.keep) for (const [kk, v] of this.map) { if (this.map.size <= NODES.keep) break; if (v.n > 0 || now > v.t) this.map.delete(kk); }
    return o;
  }
  peek(x: number, y: number) { return this.map.get(y * this.R.W + x) || null; }
  /* the shared bank of a spot's 8 m square (SF.BANK), made full or renewed if its timer has run out; null where no bank applies */
  bank(s: Spot, now: number, rng: () => number): BankState | null {
    if (!banked(s)) return null;
    const k = this.SF.bankKey(s.skill, s.x, s.y); let b: BankState | null = this.SF.bankLive(this.banks.get(k), now);
    if (!b) {
      let stock = 0;
      if (s.skill !== 'fishing') { const reg = this.SF.REGIONS[s.tier], zone = s.skill === 'mining' ? this.zoneAt(s.x, s.y) : null, dt = zone ? this.SF.DUNGEON_ORE[zone] : null; stock = dt ? dt.stock : reg.stock; }
      b = this.SF.bankNew(s.skill, stock, rng) as BankState; this.banks.set(k, b);
    }
    return b;
  }
  peekBank(s: Spot, now: number): BankState | null { return banked(s) ? this.SF.bankLive(this.banks.get(this.SF.bankKey(s.skill, s.x, s.y)), now) || null : null; }
  /* seconds until a square first worked now comes back full: its kind's time, hastened on busy ground (regrowth.ts) */
  bankRefillNow(s: Spot, now: number, rng: () => number) { const base = this.SF.bankRefill(s.skill, rng, s.skill === 'fishing' ? 0 : this.refillOf(s)); return s.skill === 'fishing' ? base : this.crowd.refill(s, base, now, true); }
  /* exhausted nodes whose refill time has passed: forgotten (the next touch makes the new generation). Returns their tiles. */
  refilled(now: number): [number, number][] {
    const out: [number, number][] = [];
    for (const [k, v] of this.map) if (v.n <= 0 && now > v.t) { this.map.delete(k); out.push([k % this.R.W, Math.floor(k / this.R.W)]); }
    for (const [k, b] of this.banks) if (b.t && now >= b.t) this.banks.delete(k);   // back full: the next take rolls a fresh one
    this.crowd.prune(now);
    return out;
  }
  pack(now: number) {
    const nodes: (number | string)[][] = []; for (const [k, v] of this.map) nodes.push([k, v.gen, v.spec || 0, v.n, v.max, v.n > 0 ? 0 : Math.max(0, Math.round((v.t - now) * 10) / 10)]);
    const banks: number[][] = []; for (const [k, b] of this.banks) if (b.t && now < b.t) banks.push([k, b.n, b.max, Math.round((b.t - now) * 10) / 10]);   // a bank still untouched is the same as a fresh one
    return { gen: this.genSeq, nodes, banks };
  }
  unpack(d: any, now: number, away: number) {
    this.map.clear(); this.genSeq = 0;
    if (!d || typeof d !== 'object' || !Number.isSafeInteger(d.gen) || d.gen < 0 || !Array.isArray(d.nodes)) throw new Error('resources row: malformed');
    this.genSeq = d.gen; let bad = 0;
    for (const r of d.nodes) {
      const ok = Array.isArray(r) && r.length === 6 && Number.isSafeInteger(r[0]) && r[0] >= 0 && r[0] < this.R.W * this.R.H && (this.R.layer[r[0]] & 3) !== 0
        && Number.isSafeInteger(r[1]) && r[1] >= 1 && r[1] <= d.gen && (r[2] === 0 || typeof r[2] === 'string') && Number.isSafeInteger(r[3]) && Number.isSafeInteger(r[4]) && r[4] >= 1 && r[3] >= 0 && r[3] <= r[4] && Number.isFinite(r[5]) && r[5] >= 0;
      if (!ok || (r[2] && !(this.SF.METAL[r[2]] || this.SF.WOOD[r[2]]))) { bad++; continue; }
      const left = r[5] - away; if (r[3] <= 0 && left <= 0) continue;   // refilled while the server was down
      this.map.set(r[0], { gen: r[1], n: r[3], max: r[4], t: r[3] <= 0 ? now + left : 0, spec: r[2] || undefined });
    }
    this.banks.clear();
    if (d.banks !== undefined && !Array.isArray(d.banks)) bad++;   // a row from before ground banks has none: every square full
    else for (const r of d.banks || []) {
      const ok = Array.isArray(r) && r.length === 4 && Number.isSafeInteger(r[0]) && r[0] >= 0 && (r[0] & 3) >= 1 && Number.isSafeInteger(r[1]) && Number.isSafeInteger(r[2]) && r[2] >= 1 && r[1] >= 0 && r[1] <= r[2] && Number.isFinite(r[3]) && r[3] >= 0;
      if (!ok) { bad++; continue; }
      const left = r[3] - away; if (left <= 0) continue;   // came back full while the server was down
      this.banks.set(r[0], { n: r[1], max: r[2], t: now + left });
    }
    return { nodes: this.map.size, banks: this.banks.size, bad };
  }
}

/* ---------- one stroke, cast or pick: game.js finishStroke / finishGather on a character (ch) ---------- */
export interface Learned { skill: string; value: number; stat?: string }
export interface Outcome {
  ok: boolean; why?: string; skill: Skill; x: number; y: number;
  hit?: boolean; item?: string; qty?: number; mat?: string; rare?: boolean; q?: number; shards?: number; shardsLost?: boolean;
  added: { def: string; qty: number }[]; learned: Learned[]; broke?: { sid: string; def: string } | null; worn?: boolean; lookChanged?: boolean;
  node?: { gen: number; n: number; max: number; left: number; spec?: string }; exhausted?: boolean; full?: boolean;
  bankDry?: boolean;   // this take emptied the square's bank (SF.BANK): the strokes stop here
  removed?: { def: string; qty: number; sid: string }[];   // UOR-6d: a bottled letter spent on its wreck
  deep?: DeepNews | null;                                  // UOR-6d: what a deep cast brought (the world acts on wreck and serpent after the command)
}
/* UOR-6d: what the world tells the resolver about a deep cast (world.ts stroke): the weather, town ground, where a chest or serpent
   can come ashore beside the angler, and how to write a new bottled letter (its wreck found by the server) */
export interface SeaCtx { storm: boolean; town: boolean; shore: { x: number; y: number } | null; letter(level: number): DS.Letter | null }
export type DeepNews = { k: 'fish' | 'rare'; id: string } | { k: 'bottle'; level: number } | { k: 'serpent' } | { k: 'calm' } | { k: 'wreck'; level: number; seed: number; x: number; y: number } | { k: 'lost' };

/* a work tool in the pack or in the hand (game.js findTool) */
export function findTool(SF: any, ch: any, id: string) { const it = SF.findTool(ch.pack, id); if (it) return it; const w = ch.equip && ch.equip.weapon; return w && w.id === id && SF.toolUses(w) > 0 ? w : null; }
/* game.js spendTool: one use; true if it broke (a tool in the hand leaves the hand) */
export function spendTool(SF: any, ch: any, it: any): boolean {
  if (ch.equip && ch.equip.weapon === it) { it.uses = SF.toolUses(it) - 1; if (it.uses <= 0) { ch.equip.weapon = null; return true; } return false; }
  return SF.spendTool(ch.pack, it);
}
export const toolFor = (skill: Skill) => TOOL[skill] || null;

export function note(SF: any, ch: any, before: { str: number; dex: number; int: number }, key: string, r: any, out: Learned[]) {
  if (r && r.gained) out.push({ skill: key, value: ch.skills[key].v });
  if (r && r.lowered) for (const k of r.loweredAll || [r.lowered]) out.push({ skill: k, value: ch.skills[k].v });   // at the 700 cap: the skills set to Lower that paid for it (one nearly empty leaves the rest to the next)
  for (const s of ['str', 'dex', 'int'] as const) if (ch[s] !== before[s] && !out.some(l => l.stat === s)) out.push({ skill: key, value: ch.skills[key] ? ch.skills[key].v : 0, stat: s });
}
export function learn(SF: any, ch: any, key: string, chance: number, hit: boolean, win: number[], rng: () => number, now: number, out: Learned[]) {
  const b = { str: ch.str, dex: ch.dex, int: ch.int };
  note(SF, ch, b, key, SF.SK.use(ch, key, chance, hit, { rng, now, target: 'node', locks: ch.statLocks }, win), out);
}
const lower = (SF: any, id: string) => String(SF.ITEMS[id].n).toLowerCase();
const nodeView = (st: NodeState, now: number) => ({ gen: st.gen, n: st.n, max: st.max, left: st.n > 0 ? 0 : Math.max(0, Math.ceil(st.t - now)) });

/* why gathering cannot start or go on here (game.js startGather), or null. loan (MP-05-10b, game.js gatherTool): Dena lends a pick
   at this face, so none of your own is needed */
export function refuseStart(SF: any, ch: any, s: Spot, st: NodeState | null, loan = false, bank: BankState | null = null, now = 0): string | null {
  const tid = toolFor(s.skill); if (tid && !findTool(SF, ch, tid) && !(loan && s.skill === 'mining')) return 'You need a ' + lower(SF, tid) + '.';
  if (s.skill !== 'fishing') {
    if (s.skill !== 'forage' && SF.SK.value(ch, s.skill) < SF.NODE_TIER_MIN[s.tier]) return `This is grade ${s.tier + 1}; it needs ${SF.SKILL[s.skill].n} ${SF.NODE_TIER_MIN[s.tier]}.`;
    if (st && st.n <= 0) return EXHAUSTED;
  }
  if (bank && bank.n <= 0) return bankDry(SF, s, bank, now);
  if (SF.EQ.encumbrance(ch).ratio > 1 + 1e-9) return 'You are carrying too much.';
  return null;
}

/* a dry square's refusal (SF.bankDry), with the minutes until it is back */
export function bankDry(SF: any, s: Spot, bank: BankState, now: number) { return SF.bankDry(s.skill, bank.t ? Math.max(1, Math.ceil((bank.t - now) / 60)) : 0); }
export const isBankDry = (why: string | null) => !!why && / for now: try \d+ or more paces off/.test(why);

/* the stroke itself. st is the node (null for fishing); refill: its refill time in seconds; loan (MP-05-10b): a borrowed pick when you
   have none (game.js gatherTool: it wears nothing of yours); bank: the square's shared bank (SF.BANK), bankRefill its timer in seconds
   if this take starts one */
export function resolve(SF: any, ch: any, s: Spot, st: NodeState | null, refill: number, R: ResourceData, rng: () => number, now: number, loan = false, sea: SeaCtx | null = null, bank: BankState | null = null, bankRefill = 0): Outcome {
  const out: Outcome = { ok: true, skill: s.skill, x: s.x, y: s.y, added: [], learned: [] }, cap = () => SF.EQ.capFor(ch);
  const fail = (why: string): Outcome => Object.assign(out, { ok: false, why });
  const diff = SF.NODE_TIER_DIFF[s.tier];
  if (s.skill === 'mining' || s.skill === 'lumberjacking') {
    const sk = s.skill;
    if (!st || st.n <= 0) return fail('This is exhausted for now.');
    if (bank && bank.n <= 0) return fail(bankDry(SF, s, bank, now));
    const tool = findTool(SF, ch, toolFor(sk)!); if (!tool && !(loan && sk === 'mining')) return fail('You need a ' + lower(SF, toolFor(sk)!) + '.');
    const v = SF.SK.value(ch, sk), hch = SF.opposed(v, diff), hit = rng() < hch; let win = SF.SK.HARVEST.common;
    out.hit = hit;
    if (hit) {
      const mat = SF.strokeMaterial(sk, st.spec, v, rng), id = sk === 'mining' ? SF.oreId(mat) : SF.logId(mat), q = SF.STROKE_YIELD[sk];
      const add = SF.addItem(ch.pack, SF.newItem(id, q), cap());
      if (!add.ok) return fail(`No room for ${q} ${lower(SF, id)}: ${add.reason}. Nothing was taken.`);   // commit nothing
      out.added.push({ def: id, qty: q }); out.item = id; out.qty = q; out.mat = mat; out.rare = mat !== SF.commonOf(sk);
      if (out.rare) win = SF.SK.HARVEST.rare(SF.gateFor(sk, mat));
      st.n--; if (st.n <= 0) { st.t = now + refill; out.exhausted = true; }
      if (bank) { SF.bankTake(bank, now, bankRefill); if (bank.n <= 0) out.bankDry = true; }
      if (sk === 'mining' && rng() < .12) { const r2 = SF.addItem(ch.pack, SF.newItem('ironshard', 2), cap()); if (r2.ok) { out.shards = 2; out.added.push({ def: 'ironshard', qty: 2 }); } else out.shardsLost = true; }
    }
    learn(SF, ch, sk, hch, hit, win, rng, now, out.learned);
    if (tool) { const wasHeld = ch.equip && ch.equip.weapon === tool;
      out.worn = true; if (spendTool(SF, ch, tool)) { out.broke = { sid: tool.sid, def: tool.id }; out.lookChanged = wasHeld; } }
    out.node = nodeView(st, now); return out;
  }
  if (s.skill === 'fishing') {
    const rod = findTool(SF, ch, 'rod'); if (!rod) return fail('You need a fishing rod.');
    if (bank && bank.n <= 0) return fail(bankDry(SF, s, bank, now));
    const wasHeld = ch.equip && ch.equip.weapon === rod;
    out.worn = true; if (spendTool(SF, ch, rod)) { out.broke = { sid: rod.sid, def: rod.id }; out.lookChanged = wasHeld; }
    const ch0 = SF.opposed(SF.SK.value(ch, 'fishing'), diff), hit = rng() < ch0; out.hit = hit;
    learn(SF, ch, 'fishing', ch0, hit, SF.SK.HARVEST.common, rng, now, out.learned);
    if (!hit) return out;
    if (bank) { SF.bankTake(bank, now, bankRefill); if (bank.n <= 0) out.bankDry = true; }   // a bite takes from these waters' bank
    if (s.tier === DS.TIER && sea) return deepCatch(SF, ch, s, sea, rng, out, cap());   // UOR-6d
    const fish = SF.newItem('fish', 1, s.tier ? { q: s.tier } : null), add = SF.addItem(ch.pack, fish, cap());
    if (!add.ok) { out.full = true; out.why = 'Your pack is full: ' + add.reason + '. The fish slips back into the water.'; return out; }
    out.added.push({ def: 'fish', qty: 1 }); out.item = 'fish'; out.qty = 1; if (s.tier) out.q = s.tier; return out;
  }
  /* forage: picking reagents takes no skill and no tool in the Second Age */
  if (!st || st.n <= 0) return fail('This is exhausted for now.');
  const id = R.forage[String(s.tile)]; if (!id || !SF.ITEMS[id]) return fail('There is nothing to gather here.');
  const q = 1 + (s.tier >= 2 ? 1 : 0), add = SF.addItem(ch.pack, SF.newItem(id, q, s.tier ? { q: s.tier } : null), cap());
  if (!add.ok) return fail('Your pack is full: ' + add.reason + '. Nothing was taken.');
  out.added.push({ def: id, qty: q }); out.item = id; out.qty = q; if (s.tier) out.q = s.tier;
  st.n--; if (st.n <= 0) { st.t = now + refill; out.exhausted = true; }
  out.node = nodeView(st, now); return out;
}

/* UOR-6d (src/deepsea.js dsCatch): a good cast into deep water. The pack changes here (inside the stroke's command); the chest and
   the serpent are the world's, after the command (world.ts deepAfter). */
function deepCatch(SF: any, ch: any, s: Spot, sea: SeaCtx, rng: () => number, out: Outcome, cap: number): Outcome {
  const v = SF.SK.value(ch, 'fishing'), letter = DS.letterIn(ch.pack.items, s.x, s.y);
  let c: DS.Catch = DS.roll(rng, { skill: v, storm: sea.storm, town: sea.town, near: !!letter });
  if (c.k === 'wreck') {
    if (!sea.shore) { out.deep = { k: 'lost' }; return out; }
    const i = ch.pack.items.indexOf(letter); if (i < 0) { out.deep = { k: 'lost' }; return out; }
    if (letter.qty > 1) letter.qty--; else ch.pack.items.splice(i, 1); ch.pack.ver = (ch.pack.ver || 0) + 1;
    out.removed = [{ def: 'sosnote', qty: 1, sid: letter.sid }];
    out.deep = { k: 'wreck', level: DS.levelOf(letter), seed: letter.seed, x: sea.shore.x, y: sea.shore.y }; return out;
  }
  if (c.k === 'serpent') { out.deep = sea.town || !sea.shore ? { k: 'calm' } : { k: 'serpent' }; return out; }
  let item: any = null;
  if (c.k === 'bottle') { const f = sea.letter(c.level); if (f) { item = SF.newItem('sosnote', 1, f); out.deep = { k: 'bottle', level: c.level }; } else c = { k: 'fish', id: DS.fishOf(v, rng) }; }
  if (!item) { const id = (c as { id: string }).id; item = SF.newItem(id, 1); out.deep = { k: c.k === 'rare' ? 'rare' : 'fish', id }; }
  const add = SF.addItem(ch.pack, item, cap);
  if (!add.ok) { out.full = true; out.why = 'Your pack is full: ' + add.reason + '. The catch slips back into the water.'; out.deep = null; return out; }
  out.added.push({ def: item.id, qty: 1 }); out.item = item.id; out.qty = 1; return out;
}

/* survey / read the grain (game.js startSurvey + TASKS.survey): what the node holds, if the character can tell */
export function survey(SF: any, ch: any, s: Spot, st: NodeState) {
  const ok = SF.SK.value(ch, s.skill) >= SF.gateFor(s.skill, st.spec);
  return { gen: st.gen, id: ok ? st.spec || null : null, n: st.n, max: st.max };
}
export function refuseSurvey(SF: any, ch: any, s: Spot, st: NodeState): string | null {
  if (s.skill !== 'mining' && s.skill !== 'lumberjacking') return 'There is nothing to survey here.';
  const tid = toolFor(s.skill)!; if (!findTool(SF, ch, tid)) return 'Surveying needs a ' + lower(SF, tid) + '.';
  if (SF.SK.value(ch, s.skill) < SF.NODE_TIER_MIN[s.tier]) return `This ground needs ${SF.SKILL[s.skill].n} ${SF.NODE_TIER_MIN[s.tier]}.`;
  if (st.n <= 0) return 'Nothing left to read here until it refills.';
  return null;
}

/* the realm's nodes through a restart (docs/server/LIVING_WORLD.md: a WorldSystem, one row per realm, key 'resources') */
export function resourcesSystem(nodes: () => Nodes | null, now: () => number, note: (what: string, extra: Record<string, unknown>) => void = () => {}): WorldSystem {
  return { key: 'resources', version: 1,
    restore(saved, away) {
      const n = nodes(); if (!n) return;
      if (!saved) { n.map.clear(); n.genSeq = 0; return; }
      if (saved.version !== 1) throw new Error('resources row: unknown version ' + saved.version);
      const r = n.unpack(saved.data, now(), away); note('resource nodes restored', r);
    },
    snapshot: () => { const n = nodes(); return n ? n.pack(now()) : { gen: 0, nodes: [] }; } };
}
