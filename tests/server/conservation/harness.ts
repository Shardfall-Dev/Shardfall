/* MP-02-06 — the conservation harness (docs/server/CONSERVATION.md).
   A seeded random workload of drops, takes, purchases, sales, deposits and withdrawals by many bots against the REAL server
   in a child process, with faults at random points:
     · kill -9 of the server process (then the database is checked while nothing writes, and a new process is started on it;
       bots reconnect and send their unanswered command again with the same retry key);
     · database disconnects (every connection of the server is terminated by PostgreSQL);
     · write-failure windows (every item write fails for a few seconds: the server answers 'unsaved' and retries).
   After every crash and at the end the invariants in invariants.ts are checked; at the end the server is also stopped cleanly
   and every bot's last backpack (what the server last told it) is compared with the database.
   Needs the services from server/dev/docker-compose.yml, like tests/server.
     npm run test:conservation -- --seed 7 --bots 24 --seconds 120 --kills 4 --disconnects 4 --fail-windows 3
   The seed fixes every bot's choices and the fault schedule; the interleaving still depends on timing, so a failure prints the
   seed, the fault log and the violations, and the database is kept (--keep) for a look. */
import crypto = require('node:crypto');
import path = require('node:path');
import cp = require('node:child_process');
import net = require('node:net');
import pg = require('pg');
import WebSocket = require('ws');
import COL = require('../../../shared/collision');
import P = require('../../../shared/protocol');
import R = require('../../../shared/release');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadConfig, findRepoRoot } from '../../../server/src/config';
import { migrate } from '../../../server/src/db/migrate';
import { Sessions } from '../../../server/src/auth/sessions';
import { devJwt } from '../../../server/dev/keys';
import { check, snapshot, type Violation } from './invariants';

const ROOT = findRepoRoot();
const ADMIN_DB = process.env.TEST_ADMIN_DATABASE_URL || 'postgres://postgres:postgres@localhost:54329/postgres';
const AUTH_URL = process.env.TEST_SUPABASE_AUTH_URL || 'http://localhost:9999';
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const SHOP = 'Gus, provisioner', BANK = 'Odile, banker';
export const TRACKED = ['bandage', 'cloth'];   // what the bots buy and sell: counted item by item (invariant 5)

export interface Options {
  seed: number; bots: number; seconds: number; kills: number; disconnects: number; failWindows: number;
  keep?: boolean; log?: (line: string) => void;
  outlaws?: boolean;     // a band of outlaws robs, dies and walks back all through the run, NPC custody on (outlaw-server.ts); `--outlaws`
  contracts?: boolean;   // the bank bots also work the notice board's contracts (#492 campaign A); default on, `--no-contracts` to play the older workload
}
export interface Report {
  seed: number; ok: boolean; violations: (Violation & { at: string })[]; faults: string[]; checks: number;
  commands: { sent: number; saved: number; unsaved: number; refused: number; replayed: number; timeouts: number; resent: number; takes: number };
  start: { supply: number; items: number }; end: { supply: number; items: number; journal: number } | null; db: string; seconds: number;
}

/* ---------- seeded randomness ---------- */
export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)), pick: <T>(l: T[]): T => l[Math.floor(next() * l.length)] };
}
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/* ---------- the server, as a separate process ---------- */
class ServerProc {
  proc: cp.ChildProcess | null = null; tail: string[] = []; fatal: string[] = []; base: string;
  expected = false; died: { code: number | null; sig: string | null; fatal: string[]; tail: string[] } | null = null;   // an exit nobody asked for
  constructor(public env: Record<string, string>, public port: number, private entry = 'server/src/index.ts') { this.base = `http://localhost:${port}`; }
  async start() {
    const p = cp.spawn(process.execPath, ['--import', 'tsx', path.join(ROOT, this.entry)], { cwd: ROOT, env: Object.assign({}, process.env, this.env), stdio: ['ignore', 'pipe', 'pipe'] });
    this.proc = p; this.expected = false; this.fatal = [];
    p.once('exit', (code, sig) => { if (!this.expected && this.proc === p) this.died = { code, sig: sig || null, fatal: this.fatal.slice(-3), tail: this.tail.slice(-8) }; });
    const keep = (d: Buffer) => { for (const l of String(d).split('\n')) if (l.trim()) { this.tail.push(l.slice(0, 2000)); if (/"level":60/.test(l)) this.fatal.push(l.slice(0, 3000)); if (this.tail.length > 60) this.tail.shift(); } };
    p.stdout!.on('data', keep); p.stderr!.on('data', keep);
    const t0 = Date.now();
    while (Date.now() - t0 < 90_000) {
      if (p.exitCode !== null) throw new Error('the server exited at boot (' + p.exitCode + '):\n' + this.tail.join('\n'));
      try { const r = await fetch(this.base + '/api/health'); const j: any = await r.json(); if (r.status === 200 && j.tick > 0) return; } catch { /* not listening yet */ }
      await sleep(200);
    }
    throw new Error('the server did not become healthy:\n' + this.tail.join('\n'));
  }
  private exited() { const p = this.proc!; return p.exitCode !== null || p.signalCode !== null ? Promise.resolve() : new Promise<void>(r => p.once('exit', () => r())); }
  async kill9() { if (!this.proc) return; this.expected = true; this.proc.kill('SIGKILL'); await this.exited(); this.proc = null; }
  async stop() {
    if (!this.proc) return; const p = this.proc; this.expected = true; p.kill('SIGTERM');
    const t = setTimeout(() => p.kill('SIGKILL'), 20_000); await this.exited(); clearTimeout(t); this.proc = null;
    return p.exitCode;
  }
}

/* ---------- a bot ---------- */
interface Item { id: string; itemDef: string; qty: number; props?: any }
interface Cmd { key: string; type: 'item' | 'counter' | 'contract'; p: any; journaled: boolean; sent: number; unsaved?: boolean }
class Bot {
  ws: WebSocket | null = null; ready = false; keeper = 0; looks: number[] = []; pack: Item[] = []; bank: Item[] = []; offers: Record<string, number> = {}; board: any[] = []; owed = 0;
  piles = new Map<number, Item[]>(); pending: Cmd | null = null; n = 0; journaledKeys = new Set<string>(); seq = 0;
  constructor(public i: number, public group: 'shop' | 'bank', public characterId: string, public cookie: string, public r: ReturnType<typeof rng>, public h: Harness) {}
  get keeperName() { return this.group === 'shop' ? SHOP : BANK; }
  key() { return `cons-${this.h.o.seed}-${this.i}-${++this.n}-${crypto.randomBytes(4).toString('hex')}`; }
  async connect(): Promise<boolean> {
    this.ready = false; this.piles.clear(); this.looks = []; this.keeper = 0;
    const ws = new WebSocket(this.h.srv.base.replace(/^http/, 'ws') + '/ws', { headers: { origin: this.h.srv.base, cookie: this.cookie } });
    this.ws = ws;
    const opened = await new Promise<boolean>(res => { ws.once('open', () => res(true)); ws.once('error', () => res(false)); ws.once('unexpected-response', () => res(false)); });
    if (!opened) { this.ws = null; return false; }
    ws.on('message', d => { try { this.on(JSON.parse(String(d))); } catch { /* a state frame we do not read */ } });
    ws.on('close', () => { if (this.ws === ws) { this.ws = null; this.ready = false; } });
    ws.on('error', () => {});
    this.send('hello', { characterId: this.characterId, release: { build: R.buildId(ROOT) || undefined, rules: R.rulesHash(ROOT) } }, 'hello-' + crypto.randomBytes(6).toString('hex'));
    const t0 = Date.now(); while (!this.ready && this.ws && Date.now() - t0 < 10_000) await sleep(50);
    if (!this.ready) { try { ws.terminate(); } catch { /* */ } return false; }
    while (!this.keeper && this.ws && Date.now() - t0 < 10_000) await sleep(50);
    /* the command this bot was waiting on when the connection went: sent again with the same retry key (answered from the
       journal if it was saved, applied now if it was not, never both) */
    if (this.pending && this.ws) { this.h.stats.resent++; this.pending.sent = Date.now(); this.send(this.pending.type, this.pending.p, this.pending.key); }
    return !!this.ws;
  }
  send(type: string, p: object, id: string) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ v: P.PROTOCOL_VERSION, type, id, p })); }
  private on(m: any) {
    const p = m.p || {};
    switch (m.type) {
      case 'welcome': this.ready = true; break;
      case 'actor.enter':
        if (p.kind === 'npc' && p.name === this.keeperName) this.keeper = p.nid;
        else if (p.kind === 'remains' && p.pile) {   // MP-03-03: announced without contents; a bot opens it to see what lies there
          this.piles.set(p.nid, []);
          if (p.full) this.looks.push(p.nid);   // one at a time (act): a counter can have a hundred things on the ground round it, and as many looks at once is a flood
        }
        break;
      case 'remains': if (this.piles.has(p.nid)) { if (Array.isArray(p.items)) this.piles.set(p.nid, p.items); else if (!p.full) this.piles.set(p.nid, []); } break;
      case 'actor.leave': this.piles.delete(p.nid); break;
      case 'inv': this.pack = p.pack || []; this.seq++; break;
      case 'counter': if (p.offers) this.offers = p.offers; if (Array.isArray(p.bank)) this.bank = p.bank; break;
      case 'combat': {
        if (p.k === 'board') { this.board = Array.isArray(p.contracts) ? p.contracts : []; this.owed = p.owed ? p.owed.n : 0; }   // SBX-4: the contracts on this board and what the bank keeps for this bot
        if (!m.id) break;
        const c = this.pending && this.pending.key === m.id ? this.pending : null;
        if (p.k === 'saved') {
          if (this.journaledKeys.has(m.id)) this.h.acked.add(m.id);
          this.h.stats.saved++; if (p.replay) this.h.stats.replayed++;
          if (c) this.pending = null;
        } else if (p.k === 'unsaved') { this.h.stats.unsaved++; if (c) c.unsaved = true; }
        else if (p.k === 'refused') { this.h.stats.refused++; if (c && !p.partial) this.pending = null; }
        break;
      }
    }
  }
  private packOf(defs: string[]) { return this.pack.filter(it => defs.includes(it.itemDef) && it.qty > 0); }
  /* one random command (or nothing to do) */
  act() {
    if (!this.ws || !this.ready || !this.keeper) return;
    const look = this.looks.shift(); if (look !== undefined && this.piles.has(look)) this.send('item', { op: 'open', from: look }, 'look-' + crypto.randomBytes(6).toString('hex'));
    if (this.pending) { if (Date.now() - this.pending.sent > (this.pending.unsaved ? 40_000 : 15_000)) { this.h.stats.timeouts++; this.pending = null; } return; }
    const r = this.r, at = this.keeper, gold = this.packOf(['gold'])[0], goods = this.packOf(TRACKED);
    const piles = [...this.piles.entries()].filter(([, l]) => l.length);
    const roll = r.next();
    let type: 'item' | 'counter' | 'contract' = 'counter', p: any = null;
    if (roll < .08) { this.send('counter', { op: 'open', at }, 'open-' + crypto.randomBytes(6).toString('hex')); return; }   // fresh offers and bank list; not journaled
    if (this.group === 'shop' && roll < .38) {
      if (r.next() < .55 || !goods.length) p = { op: 'buy', at, itemDef: r.pick(TRACKED), qty: r.int(1, 4) };
      else { const sellable = goods.filter(it => this.offers[it.id] !== undefined); if (!sellable.length) { this.send('counter', { op: 'open', at }, 'open-' + crypto.randomBytes(6).toString('hex')); return; } const it = r.pick(sellable); p = { op: 'sell', at, item: it.id, qty: r.int(1, Math.min(3, it.qty)) }; }
    } else if (this.group === 'bank' && roll < .38) {
      const x = r.next();
      if (x < .3 && gold) p = { op: 'depositgold', at };
      else if (x < .6 && goods.length) p = { op: 'deposit', at, item: r.pick(goods).id };
      else if (this.bank.length) { const it = r.pick(this.bank.filter(b => b.itemDef !== 'gold').concat(this.bank)); p = r.next() < .35 && it.qty > 1 ? { op: 'withdraw', at, item: it.id, qty: r.int(1, it.qty - 1) } : { op: 'withdraw', at, item: it.id }; }   // #492: part of a stack, too
      else { this.send('counter', { op: 'open', at }, 'open-' + crypto.randomBytes(6).toString('hex')); return; }
    } else if (this.group === 'bank' && roll < .58 && this.h.o.contracts !== false) {
      /* SBX-4 (#492): the bank bots also post deliveries for the goods they trade, deliver to each other's, take their own down and collect
         what the bank keeps for them (escrow, parcels), so the crash and write-failure windows land on them too */
      type = 'contract';
      const mine = this.board.filter(c => c.mine), open = this.board.filter(c => !c.mine && c.kind === 'deliver' && c.to === 'quay' && this.packOf([c.item]).reduce((n, it) => n + it.qty, 0) >= c.qty);
      const x = r.next();
      if (x < .3) p = { op: 'post', at, kind: 'deliver', item: r.pick(TRACKED), qty: r.int(1, 3), to: 'quay', reward: r.int(50, 70) };
      else if (x < .55 && open.length) p = { op: 'deliver', at, id: r.pick(open).id };
      else if (x < .7 && mine.length) p = { op: 'cancel', at, id: r.pick(mine).id };
      else if (x < .85 && this.owed > 0) p = { op: 'collect', at };
      else { this.send('board', { op: 'read', at }, 'look-' + crypto.randomBytes(6).toString('hex')); return; }
    } else if (roll < .68) {
      type = 'item';
      const from = r.next() < .6 && gold ? gold : goods.length ? r.pick(goods) : gold; if (!from) return;
      p = { op: 'drop', item: from.id, qty: r.int(1, Math.min(from.itemDef === 'gold' ? 25 : 3, from.qty)) };
    } else {
      type = 'item'; if (!piles.length) return;
      const [nid, l] = r.pick(piles);
      this.h.stats.takes++;
      if (r.next() < .25) p = { op: 'takeall', from: nid };
      else { const it = r.pick(l); p = { op: 'take', from: nid, item: it.id }; if (r.next() < .5 && it.qty > 1) p.qty = r.int(1, it.qty - 1); }
    }
    const key = this.key(); this.journaledKeys.add(key);
    this.pending = { key, type, p, journaled: true, sent: Date.now() };
    this.h.stats.sent++; this.send(type, p, key);
  }
  close() { try { this.ws?.terminate(); } catch { /* */ } this.ws = null; this.ready = false; }
}

/* ---------- the harness ---------- */
export class Harness {
  srv!: ServerProc; admin!: pg.Pool; bots: Bot[] = []; acked = new Set<string>(); faults: string[] = []; violations: (Violation & { at: string })[] = [];
  stats = { sent: 0, saved: 0, unsaved: 0, refused: 0, replayed: 0, timeouts: 0, resent: 0, takes: 0 }; checks = 0;
  goodsAtStart: Record<string, number> = {}; dbName = ''; dbUrl = ''; t0 = 0; private running = false;
  constructor(public o: Options) {}
  log(s: string) { (this.o.log || (() => {}))(`[${((Date.now() - this.t0) / 1000).toFixed(1)}s] ${s}`); }
  fault(s: string) { this.faults.push(`${((Date.now() - this.t0) / 1000).toFixed(1)}s ${s}`); this.log(s); }

  async setup() {
    this.t0 = Date.now();
    this.dbName = 'sf_cons_' + crypto.randomBytes(5).toString('hex');
    const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`create database ${this.dbName}`); await a.end();
    this.dbUrl = ADMIN_DB.replace(/\/[^/]*$/, '/' + this.dbName);
    const mc = new pg.Client({ connectionString: this.dbUrl }); await mc.connect(); await migrate(mc); await mc.end();
    this.admin = new pg.Pool({ connectionString: this.dbUrl, max: 3, application_name: 'sf-harness' });
    this.admin.on('error', () => {});
    await this.admin.query(`create or replace function public.sf_cons_fail() returns trigger language plpgsql as $$ begin raise exception 'conservation harness: injected write failure'; end $$`);
    const port = await new Promise<number>((res, rej) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = (s.address() as net.AddressInfo).port; s.close(() => res(p)); }); s.on('error', rej); });
    const env: Record<string, string> = {
      NODE_ENV: 'test', PORT: String(port), HOST: '127.0.0.1', PUBLIC_URL: `http://localhost:${port}`, DATABASE_URL: this.dbUrl, DATABASE_SSL: 'off',
      SUPABASE_AUTH_URL: AUTH_URL, SUPABASE_ANON_KEY: devJwt('anon'), SUPABASE_SERVICE_ROLE_KEY: devJwt('service_role'),
      SESSION_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64'), AUTH_RATE_LIMIT_PER_MINUTE: '1000', RATE_LIMIT_PER_MINUTE: '100000',
      WS_MAX_PER_IP: '100000',   // every bot comes from 127.0.0.1: past the real cap the others never got in, and played nothing
      LOG_LEVEL: process.env.TEST_LOG_LEVEL || 'warn', METRICS_LOG_SECONDS: '0',
    };
    this.srv = new ServerProc(env, port, this.o.outlaws ? 'tests/server/conservation/outlaw-server.ts' : undefined); await this.srv.start();
    this.log(`server up on ${this.srv.base}, database ${this.dbName}`);
    /* accounts and characters: a session made directly (as tests/server do), the character through the real API, then placed at
       its counter (half at a shop, half at a bank) */
    const sessions = new Sessions(this.admin as any, loadConfig(env as any), null as any);
    const T = loadTerrain(ROOT), ECO = loadEconomy(ROOT, T.hash);
    const spot = (name: string, k: number) => { const p = ECO.posts.find(x => x.name === name)!; return COL.nearestStand(T.world, p.x + ((k % 3) - 1) * .4, p.y + 1.2, 6)!; };
    for (let i = 0; i < this.o.bots; i++) {
      const s = await sessions.create({ user: { id: 'cons-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
      const cookie = `sf_session=${s.token}`;
      const name = 'Cons' + crypto.randomBytes(4).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
      const look = { body: 'male', skinTone: 'light', hairStyle: 'short', hairColor: 'darkbrown', facialHairStyle: 'none', facialHairColor: 'darkbrown', clothingColor: 'oatmeal', cloak: 'teal' };
      const res = await fetch(this.srv.base + RT, { method: 'POST', headers: { 'content-type': 'application/json', origin: this.srv.base, 'x-shardfall': '1', 'x-csrf-token': s.csrf, cookie },
        body: JSON.stringify({ name, look, str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }) });
      const j: any = await res.json(); if (res.status !== 201) throw new Error('character creation ' + res.status + ' ' + JSON.stringify(j));
      const group = i % 2 ? 'bank' : 'shop', at = spot(group === 'shop' ? SHOP : BANK, i);
      await this.admin.query('update game.characters set position = $2 where id = $1', [j.character.id, JSON.stringify({ map: REALM, town: 'quay', x: at.x, y: at.y })]);
      this.bots.push(new Bot(i, group, j.character.id, cookie, rng(this.o.seed * 1009 + i), this));
    }
    const s0 = await snapshot(this.admin, REALM, TRACKED); this.goodsAtStart = s0.goods;
    this.log(`${this.bots.length} characters; supply ${s0.supply}, items ${s0.items}, goods ${JSON.stringify(s0.goods)}`);
    await this.checkNow('start');
    return { supply: s0.supply, items: s0.items };
  }

  async checkNow(at: string) {
    this.checks++;
    const { violations, snap } = await check(this.admin, REALM, { defs: TRACKED, goodsAtStart: this.goodsAtStart, acked: this.acked });
    for (const v of violations) this.violations.push(Object.assign({ at }, v));
    if (violations.length) this.log(`CHECK ${at}: ${violations.length} violation(s): ${JSON.stringify(violations).slice(0, 1500)}`);
    else this.log(`check ${at}: ok (${snap.items} items, ${snap.groundStacks} on the ground, supply ${snap.supply}, ${snap.journal} journal rows, ${this.acked.size} confirmed commands)`);
    return snap;
  }
  async connectAll() {
    await Promise.all(this.bots.map(async b => { for (let k = 0; k < 5 && !(await b.connect()); k++) await sleep(300 + k * 300); }));
    const n = this.bots.filter(b => b.ready).length; if (n < this.bots.length) this.log(`${this.bots.length - n} bot(s) did not get in`);
  }
  /* bots act every 40-120 ms each; a bot whose connection went reconnects */
  private async drive() {
    while (this.running) {
      if (this.srv.died) { await this.serverDied(); continue; }
      for (const b of this.bots) { if (!this.running) break; if (!b.ws && this.srv.proc) { void b.connect(); continue; } if (b.r.next() < .5) b.act(); }
      await sleep(40 + Math.floor(Math.random() * 40));
    }
  }

  /* the server stopped by itself (an exception it did not survive): a finding in its own right (a database disconnect or a
     failing write must never take the process down); the database is checked as after a crash, and a new process started */
  private async serverDied() {
    const d = this.srv.died!; this.srv.died = null; this.srv.proc = null; for (const b of this.bots) b.close();
    this.violations.push({ at: 'server exit', check: 'alive', detail: d });
    this.fault(`the server exited by itself (code ${d.code}, signal ${d.sig}): ${(d.fatal[0] || d.tail.join(' | ')).slice(0, 600)}`);
    await this.writesWork();
    await this.checkNow('after the server exited');
    await this.srv.start(); this.fault('restarted after the exit'); await this.connectAll();
  }
  /* killed while the bots go on sending: commands are in flight, writes half-way */
  async kill9(n: number, drive: Promise<void>) {
    const inFlight = this.bots.filter(b => b.pending).length;
    await this.srv.kill9(); this.running = false; await drive; for (const b of this.bots) b.close();
    this.fault(`kill -9 #${n} (${inFlight} commands in flight)`);
    await this.writesWork();
    await this.checkNow(`after kill -9 #${n}`);
    await this.srv.start(); this.fault(`restarted after kill -9 #${n}`);
    await this.checkNow(`after restart #${n}`);
    await this.connectAll();
  }
  async disconnect(n: number) {
    const r = await this.admin.query(`select pg_terminate_backend(pid) from pg_stat_activity where datname = $1 and application_name = 'shardfall-server'`, [this.dbName]);
    this.fault(`database disconnect #${n}: ${r.rowCount} server connection(s) terminated`);
  }
  private async writesWork() { await this.admin.query(`drop trigger if exists sf_cons_fail on game.items`); if (this.o.outlaws) await this.admin.query(`drop trigger if exists sf_cons_fail on game.econ_journal`); }
  private failing: Promise<void> = Promise.resolve();   // one window at a time: two at once met on the same trigger
  failWindow(n: number, ms: number) { return this.failing = this.failing.then(() => this.failOnce(n, ms)); }
  private async failOnce(n: number, ms: number) {
    await this.writesWork();
    await this.admin.query(`create trigger sf_cons_fail before insert or update on game.items for each row execute function public.sf_cons_fail()`);
    if (this.o.outlaws) await this.admin.query(`create trigger sf_cons_fail before insert on game.econ_journal for each row when (new.op like 'npc_%') execute function public.sf_cons_fail()`);
    this.fault(`item writes fail #${n} for ${ms} ms`);
    await sleep(ms);
    await this.writesWork();
  }

  async run(): Promise<Report> {
    const o = this.o, plan = rng(o.seed ^ 0x5eed), dur = o.seconds * 1000;
    const start = await this.setup();
    await this.connectAll();
    /* the fault schedule: random moments in the run (the last 15 % stays quiet so the end state settles) */
    type F = { at: number; kind: 'kill' | 'disc' | 'fail'; n: number; ms?: number };
    const sched: F[] = [];
    for (let i = 1; i <= o.kills; i++) sched.push({ at: plan.int(dur * .1, dur * .85), kind: 'kill', n: i });
    for (let i = 1; i <= o.disconnects; i++) sched.push({ at: plan.int(dur * .05, dur * .85), kind: 'disc', n: i });
    for (let i = 1; i <= o.failWindows; i++) sched.push({ at: plan.int(dur * .05, dur * .8), kind: 'fail', n: i, ms: plan.int(800, 3500) });
    sched.sort((a, b) => a.at - b.at);
    let active = 0;   // time spent on the workload, not on the checks and restarts
    let drive: Promise<void> = Promise.resolve();
    const go = () => { this.running = true; drive = this.drive(); };
    go();
    for (const f of sched) {
      while (active < f.at) { await sleep(50); active += 50; }
      if (f.kind === 'kill') { await this.kill9(f.n, drive); go(); }
      else if (f.kind === 'disc') await this.disconnect(f.n);
      else void this.failWindow(f.n, f.ms!);
    }
    while (active < dur) { await sleep(50); active += 50; }
    /* the end: no new commands, the last answers come in, a clean stop, then the final checks */
    this.running = false; await drive; await this.failing;
    await this.writesWork();
    if (this.srv.died) await this.serverDied();
    const tEnd = Date.now(); while (this.bots.some(b => b.pending && b.ws) && Date.now() - tEnd < 45_000) await sleep(100);
    const open = this.bots.filter(b => b.pending && b.ws).length; if (open) this.log(`${open} command(s) still unanswered at the end`);
    await sleep(300);   // the last inventory messages
    const packs = this.bots.map(b => ({ b, pack: b.ws && b.ready ? b.pack.slice() : null }));
    const code = await this.srv.stop(); this.fault(`clean stop (exit ${code})`); if (code !== 0) this.log('server log tail:\n' + this.srv.tail.slice(-15).join('\n')); for (const b of this.bots) b.close();
    const snap = await this.checkNow('after clean stop');
    /* mirror: what the server last told each bot is in its backpack is what the database holds after a clean stop */
    for (const { b, pack } of packs) {
      if (!pack) continue;
      const rows = (await this.admin.query(`select id::text as id, item_def, qty from game.items where character_id = $1 and container = 'pack'`, [b.characterId])).rows;
      const k = (l: { id: string; def: string; qty: number }[]) => l.map(x => `${x.id}:${x.def}:${x.qty}`).sort().join(',');
      const a = k(pack.map(x => ({ id: x.id, def: x.itemDef, qty: x.qty }))), d = k(rows.map(x => ({ id: x.id, def: x.item_def, qty: Number(x.qty) })));
      if (a !== d) this.violations.push({ at: 'after clean stop', check: 'place', detail: { mirror: b.characterId, told: a.slice(0, 400), saved: d.slice(0, 400) } });
    }
    { const ops = (await this.admin.query(`select op, count(*)::int as n from game.econ_journal where op like 'contract.%' group by 1 order by 1`)).rows; this.log('contract journal rows: ' + (ops.map(x => x.op + ' ' + x.n).join(', ') || 'none')); }
    const ok = !this.violations.length;
    return { seed: o.seed, ok, violations: this.violations, faults: this.faults, checks: this.checks, commands: this.stats, start, end: { supply: snap.supply, items: snap.items, journal: snap.journal }, db: this.dbName, seconds: Math.round((Date.now() - this.t0) / 1000) };
  }
  async cleanup(keepDb: boolean) {
    try { await this.srv?.kill9(); } catch { /* */ } for (const b of this.bots) b.close();
    try { await this.admin?.end(); } catch { /* */ }
    if (!keepDb && this.dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${this.dbName} with (force)`); await a.end(); }
  }
}

export async function runConservation(o: Options): Promise<Report> {
  const h = new Harness(o);
  let rep: Report | null = null;
  try { rep = await h.run(); return rep; }
  finally { await h.cleanup(!!o.keep && !(rep && rep.ok)); if (!rep && h.srv) (o.log || (() => {}))('server log tail:\n' + h.srv.tail.join('\n')); }
}

if (require.main === module) {
  const arg = (k: string, d: number) => { const i = process.argv.indexOf('--' + k); return i > 0 ? Number(process.argv[i + 1]) : d; };
  const o: Options = { seed: arg('seed', Date.now() % 100000), bots: arg('bots', 24), seconds: arg('seconds', 120), kills: arg('kills', 4), disconnects: arg('disconnects', 4),
    failWindows: arg('fail-windows', 3), contracts: !process.argv.includes('--no-contracts'), outlaws: process.argv.includes('--outlaws'), keep: process.argv.includes('--keep'), log: s => console.log(s) };
  console.log('conservation harness', JSON.stringify(o, (k, v) => k === 'log' ? undefined : v));
  runConservation(o).then(r => {
    console.log(JSON.stringify(Object.assign({}, r, { violations: r.violations.slice(0, 20) }), null, 1));
    console.log(r.ok ? `OK: seed ${r.seed}, ${r.checks} checks, ${r.commands.saved} confirmed commands, ${r.faults.length} faults` : `FAILED: seed ${r.seed}, ${r.violations.length} violation(s)${o.keep ? ', database kept: ' + r.db : ''}`);
    process.exit(r.ok ? 0 : 1);
  }, e => { console.error(e); process.exit(1); });
}
