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
     trader   stands at the Quay provisioner and buys and sells bandages (counter commands, D-03 purses, the market, the
              confirmed-value save queue)
     banker   stands at the Quay banker and deposits and withdraws (bank rows, saves)
     talker   walks a little and speaks overhead lines (speech fan-out, the chat limiter)
     churner  walks, then leaves and comes back every minute or two (hello, character loads, the logout path, first views)
   Bots never send anything the page could not send. Refusals are counted, not failures: a crowd gets refused (an empty face,
   a full purse). What fails a run is decided by the runner (world errors, disconnects, ceilings). */
import crypto = require('node:crypto');
import WebSocket = require('ws');
import type pg = require('pg');
import COL = require('../../../shared/collision');
import P = require('../../../shared/protocol');
import R = require('../../../shared/release');
import { findRepoRoot } from '../../../server/src/config';
import { loadTerrain, type Terrain } from '../../../server/src/world/terrain';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';

const ROOT = findRepoRoot();
export const REALM = 'anniabreen';
const RT = `/api/realms/${REALM}/characters`;
const SHOP = 'Gus, provisioner', BANK = 'Odile, banker';

export type Role = 'walker' | 'hunter' | 'miner' | 'trader' | 'banker' | 'talker' | 'churner';
export const ROLES: Role[] = ['walker', 'hunter', 'miner', 'trader', 'banker', 'talker', 'churner'];
/* the default mix: shares of the population (the rest of a rounding goes to walkers) */
export const MIX: Record<Role, number> = { hunter: .35, walker: .2, miner: .12, trader: .1, banker: .05, talker: .1, churner: .08 };

export interface Target {
  base: string;                 // http://localhost:port
  db: pg.Pool;                  // the server's database (a local test database only)
  newSession(i: number): Promise<{ token: string; csrf: string }>;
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
export interface Places { T: Terrain; hunts: { x: number; y: number; key: string }[]; faces: { x: number; y: number; tx: number; ty: number }[]; shop: { x: number; y: number }; bank: { x: number; y: number }; quay: { x: number; y: number } }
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
  placesCache = { T, hunts, faces, shop: post(SHOP), bank: post(BANK), quay };
  return placesCache;
}

/* ---------- counters the runner reads ---------- */
export interface Tally {
  sent: number; bytesIn: number; msgsIn: number; states: number; welcomes: number; refused: Record<string, number>; errors: Record<string, number>;
  engages: number; targetsGone: number; loots: number; deaths: number; restores: number; strokes: number; ore: number; buys: number; sells: number;
  deposits: number; withdrawals: number; lines: number; heard: number; reconnects: number; saved: number; unsaved: number;
  /* deaths / restores: alive to ghost and back, from the bot's own state; targetsGone: a hunter's target left its view (killed, fled or out of sight) */
  closed: { role: Role; code: number; reason: string }[];   // closes nobody asked for
  welcomeMs: number[];          // hello sent to welcome received (every connect, churners included)
}
export const newTally = (): Tally => ({ sent: 0, bytesIn: 0, msgsIn: 0, states: 0, welcomes: 0, refused: {}, errors: {}, engages: 0, targetsGone: 0, loots: 0, deaths: 0, restores: 0,
  strokes: 0, ore: 0, buys: 0, sells: 0, deposits: 0, withdrawals: 0, lines: 0, heard: 0, reconnects: 0, saved: 0, unsaved: 0, closed: [], welcomeMs: [] });

const LINES = ['Well met!', 'Any orcs about?', 'Selling bandages, cheap.', 'Where is the bank?', 'Lovely day on the Quay.', 'Anyone for a hunt?', 'Hail and well met.', 'Watch out for rats.'];

interface Seen { kind: string; x: number; y: number; hp?: number; owner?: string; full?: boolean; name?: string }

/* ---------- one bot ---------- */
export class Bot {
  ws: WebSocket | null = null; ready = false; leaving = false; x = 0; y = 0; ghost = false; dir: number;
  seen = new Map<number, Seen>(); pack: { id: string; itemDef: string; qty: number }[] = []; bank: { id: string; itemDef: string }[] = [];
  keeper = 0; moveOn = false; faces: { x: number; y: number; tx: number; ty: number }[] = []; seq = 0; req = 0; target = 0; war = false; mining = false; nextAct = 0; nextChurn = 0; helloAt = 0; avoid = new Map<number, number>();
  constructor(public i: number, public role: Role, public characterId: string, public cookie: string, public base: string, public r: Rng, public t: Tally,
    public home: { x: number; y: number; face?: { tx: number; ty: number } }) { this.dir = r.next() * Math.PI * 2; }

  async connect(): Promise<boolean> {
    this.ready = false; this.seen.clear(); this.keeper = 0; this.target = 0; this.war = false; this.mining = false; this.leaving = false;
    const ws = new WebSocket(this.base.replace(/^http/, 'ws') + '/ws', { headers: { origin: this.base, cookie: this.cookie } });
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
    this.send('hello', { characterId: this.characterId, release: { build: R.buildId(ROOT) || undefined, rules: R.rulesHash(ROOT) } });
    const t0 = Date.now(); while (!this.ready && this.ws && Date.now() - t0 < 30_000) await sleep(50);
    return this.ready;
  }
  leave() { this.leaving = true; try { this.ws?.close(); } catch { /* */ } }
  send(type: string, p: object, id?: string) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    this.ws.send(JSON.stringify({ v: P.PROTOCOL_VERSION, type, id: id || `b${this.i}-${++this.req}`, p })); this.t.sent++; return true;
  }
  private on(m: any) {
    const p = m.p || {};
    switch (m.type) {
      case 'welcome': this.ready = true; this.t.welcomes++; this.t.welcomeMs.push(Date.now() - this.helloAt); break;
      case 'state': this.t.states++; if (p.you) { this.x = p.you.x; this.y = p.you.y; const g = !!p.you.ghost; if (g && !this.ghost) this.t.deaths++; if (!g && this.ghost) this.t.restores++; this.ghost = g; } break;
      case 'actor.enter':
        this.seen.set(p.nid, { kind: p.kind, x: p.x, y: p.y, hp: p.hp, owner: p.owner, full: p.full, name: p.name });
        if (p.kind === 'npc' && (p.name === SHOP || p.name === BANK)) this.keeper = p.nid;
        break;
      case 'actor.leave': { const s = this.seen.get(p.nid); if (s && s.kind === 'creature' && p.nid === this.target) this.t.targetsGone++; this.seen.delete(p.nid); if (p.nid === this.target) this.target = 0; break; }
      case 'remains': { const s = this.seen.get(p.nid); if (s) s.full = !!p.full; break; }
      case 'inv': this.pack = p.pack || []; break;
      case 'counter': if (Array.isArray(p.bank)) this.bank = p.bank; break;
      case 'say': this.t.heard++; break;
      case 'gather': if (p.k === 'stroke') { this.t.strokes++; if (p.qty) this.t.ore += p.qty; } else if (p.k === 'stop') this.mining = false; break;
      case 'combat':
        if (p.k === 'saved') this.t.saved++; else if (p.k === 'unsaved') this.t.unsaved++;
        else if (p.k === 'refused') { const k = (p.what || '?') + ':' + String(p.reason || '').slice(0, 40); this.t.refused[k] = (this.t.refused[k] || 0) + 1; if (p.what === 'gather') { this.mining = false; if (/exhausted/.test(String(p.reason))) this.moveOn = true; } }
        break;
      case 'error': if (p.code !== 'rate_limited') this.t.errors[p.code] = (this.t.errors[p.code] || 0) + 1; break;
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
    if (this.ghost) { if (now >= this.nextAct) { this.send('resurrect', { at: 'shrine' }); this.nextAct = now + 5000; } return; }
    switch (this.role) {
      case 'walker': this.wander(T, 60); break;
      case 'talker': this.wander(T, 12); if (now >= this.nextAct) { this.send('say', { t: this.r.pick(LINES) }); this.t.lines++; this.nextAct = now + 8000 + this.r.int(0, 12000); } break;
      case 'churner': this.wander(T, 40); break;
      case 'hunter': this.hunt(T, now); break;
      case 'miner': this.mine(T, now); break;
      case 'trader': case 'banker': this.counter(now); break;
    }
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
      else { this.send('counter', { op: 'sell', at, item: band.id, qty: 1 }); this.t.sells++; }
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
export class Population {
  bots: Bot[] = []; t = newTally(); private timer: NodeJS.Timeout | null = null; private P = places();
  constructor(public target: Target, public o: PopulationOptions) {}

  /* make bot i: a session, a character through the real API, then (before it ever logs in) its place and its tools */
  private async make(i: number): Promise<Bot> {
    const role = roleOf(i, this.o.mix), r = rng(this.o.seed * 7919 + i), tg = this.target, P = this.P;
    const s = await tg.newSession(i); const cookie = `sf_session=${s.token}`;
    const name = 'Pop' + crypto.randomBytes(5).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]).slice(0, 9);
    const look = { body: i % 2 ? 'female' : 'male', skinTone: 'light', hairStyle: 'short', hairColor: 'darkbrown', facialHairStyle: 'none', facialHairColor: 'darkbrown', clothingColor: 'oatmeal', cloak: 'teal' };
    const skills = role === 'miner' ? [['mining', 50], ['tactics', 30], ['healing', 20]] : [['swordsmanship', 50], ['tactics', 30], ['healing', 20]];
    const res = await fetch(tg.base + RT, { method: 'POST', headers: { 'content-type': 'application/json', origin: tg.base, 'x-shardfall': '1', 'x-csrf-token': s.csrf, cookie },
      body: JSON.stringify({ name, look, str: 45, dex: 25, int: 10, skills, town: 'quay' }) });
    const j: any = await res.json(); if (res.status !== 201) throw new Error(`character creation for bot ${i} (${role}): ${res.status} ${JSON.stringify(j)}`);
    const id = j.character.id as string;
    let home: Bot['home'] = { x: P.quay.x, y: P.quay.y };
    if (role === 'hunter') { const h = P.hunts[i % P.hunts.length]; const st = COL.nearestStand(P.T.world, h.x + r.int(-14, 14), h.y + r.int(-14, 14), 10) || COL.nearestStand(P.T.world, h.x, h.y, 24)!; home = { x: st.x, y: st.y }; }
    else if (role === 'miner') { if (!P.faces.length) throw new Error('no rock face near the Quay'); const f = P.faces[i % P.faces.length]; home = { x: f.x, y: f.y, face: { tx: f.tx, ty: f.ty } }; }
    else if (role === 'trader') home = { x: P.shop.x + r.int(-1, 1) * .4, y: P.shop.y };
    else if (role === 'banker') home = { x: P.bank.x + r.int(-1, 1) * .4, y: P.bank.y };
    else if (role === 'walker' || role === 'churner' || role === 'talker') { const st = COL.nearestStand(P.T.world, P.quay.x + r.int(-20, 20), P.quay.y + r.int(-20, 20), 8); if (st) home = { x: st.x, y: st.y }; }
    const at = COL.nearestStand(P.T.world, home.x, home.y, 3) || home;
    await tg.db.query('update game.characters set position = $2 where id = $1', [id, JSON.stringify({ map: REALM, town: 'quay', x: at.x, y: at.y })]);
    /* tools of the trade, in the pack before the first login (as the integrity tests seed rows) */
    const give = (def: string, qty: number, props: object = {}) => tg.db.query(`insert into game.items (character_id, container, slot, position, item_def, qty, props) values ($1, 'pack', null, $2, $3, $4, $5)`, [id, 80 + qty % 7 + (def.length % 5), def, qty, JSON.stringify(props)]);
    if (role === 'miner') await give('pickaxe', 1);
    if (role === 'trader' || role === 'banker') { await give('bandage', 10); await give('gold', 400); }
    const b = new Bot(i, role, id, cookie, tg.base, r, this.t, home); if (role === 'miner') b.faces = P.faces; return b;
  }

  /* grow to n bots (created and connected in small batches so the server sees logins as a ramp, not a wall) */
  async grow(n: number, batch = 10) {
    while (this.bots.length < n) {
      const k = Math.min(batch, n - this.bots.length), start = this.bots.length;
      const made = await Promise.all(Array.from({ length: k }, (_, j) => this.make(start + j)));
      const ok = await Promise.all(made.map(b => b.connect()));
      made.forEach((b, j) => { if (!ok[j]) this.t.errors['no_welcome'] = (this.t.errors['no_welcome'] || 0) + 1; this.bots.push(b); });
      const [lo, hi] = this.o.churnSeconds || [60, 120];
      for (const b of made) if (b.role === 'churner') b.nextChurn = Date.now() + 1000 * (lo + b.r.next() * (hi - lo));
    }
    if (!this.timer) this.start();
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
    setTimeout(() => { b.connect().then(ok => { if (!ok) this.t.errors['churn_no_welcome'] = (this.t.errors['churn_no_welcome'] || 0) + 1; }); }, 1500 + b.r.int(0, 2000));
  }
  connected() { return this.bots.filter(b => b.ready).length; }
  roles() { const o: Record<string, number> = {}; for (const b of this.bots) o[b.role] = (o[b.role] || 0) + 1; return o; }
  async stop() { if (this.timer) clearInterval(this.timer); this.timer = null; for (const b of this.bots) b.leave(); await sleep(300); }
}
