/* Server Living World step 1 — the world lives on the server, with or without players (docs/server/LIVING_WORLD.md).
   Living is the part of the world loop that is not about any one character:
     · boot(realms): every open realm is made when the server starts. Its systems are restored, in order, from
       game.world_state (server/src/world/store.ts), each told how long the world was away so it can catch up; a realm never
       saved starts fresh. A row that cannot be restored is kept as '<key>.rejected' and that system starts fresh; rows that
       cannot be read at all stop the boot (a saved world is never overwritten by a fresh one);
     · pulse(dt): every PULSE_TICKS the world loop calls each system's pulse, the abstract life of everything nobody is near;
     · save(): every SAVE_MS and at shutdown each system's snapshot is written if it changed, a realm's rows in one
       transaction, under the realm's epoch. A process that has been replaced by a newer one is fenced: it stops saving and
       /api/health turns 503;
     · fencing (MP-02-01, docs/server/adr/ADR-0001-realm-write-fencing.md): every LIVING.ownerCheckMs the process checks it
       still holds each realm's epoch, and every character and item write carries fenceFor(realm) and is refused by the
       database once a newer process has claimed the realm. Whichever notices first calls fence(): the process is fenced for
       good (it never tries to win the realm back) and whenFenced listeners (the gateway) stop serving players at once.
   Since MP-02-02 (step 3, the ground) the world's writes and the characters' writes go through one ordered queue (opts.queue,
   the gateway's save queue), and capture() hands a system's rows to a character's item transaction (rule 7: what passes
   between a character and the ground is written at once, together, or not at all). Snapshots are taken when a write is
   queued, so the database only ever moves from one moment to a later one, whatever is written first.
   A living system is a WorldSystem. The rules stay in src/world.js (SIM) and the shared modules; a system here only holds
   state, asks the rules and answers restore / pulse / snapshot. Every call into a system runs through World.guard. */
import type { World, WorldRows, SnapCtx } from './world';
import type { WorldStore, SaveRow, Fence } from './store';
import { isFenced } from './store';
import { dbJson } from '../db/json';
import { groundSystem } from './ground';
import { treasureSystem } from './treasure';
import { resourcesSystem } from './gather';
import { pursesSystem } from './purses';
import { marketSystem } from './market';   // MP-04-01
import { merchantSystem } from './merchant';   // MP-04-01b
import { raidsSystem } from './raids';   // MP-04-01c
import { aftermathSystem } from './aftermath';
import { adventurersSystem } from './adventurers';   // MP-04-04d
import { guildsSystem } from './guilds';   // MP-08c
import { bannerSystem } from './banner';   // BW-03
import { vendorsSystem } from './vendors';   // UOR-4a
import { boardsSystem } from './boards';   // UOR-9b
import { contractsSystem } from './contracts';   // SBX-4
import { heraldSystem } from './herald';   // SBX-7
import { escortsSystem } from './escort';
import { fixturesSystem } from './fixtures';   // PL-05-06
import { wildCampsSystem } from './wildcamps';   // random camps
import { warbandSystem } from './warband';
import { houseClockSystem, houseDebtsSystem } from './housing';   // MP-08h-05   // UOR-1d: journeys kept across a restart
import type { Ledger, Entry } from './ledger';
import type { PopulationSave } from './creatures';

export interface WorldSystem {
  readonly key: string;        // the row's key in game.world_state: lower case, no '.' (reserved for '<key>.rejected')
  readonly version: number;    // the snapshot's format; restore must read every version this system has shipped, or throw
  /* saved null: a fresh world. away: seconds since the realm was last saved (0 for a fresh world). Throwing means "this row
     cannot be used": Living keeps it as '<key>.rejected' and calls restore(null, 0). */
  restore(saved: { version: number; data: any } | null, away: number): void;
  pulse?(dt: number): void;    // dt: simulation seconds since the last pulse
  snapshot(ctx?: SnapCtx): unknown;   // plain JSON, bounded (LIVING.maxRowBytes). ctx: whose write it is for (MP-02-03, the ground)
}
export const NPC_UNSURE = 'npc:unsure';   // held (holdGround) while the outcome of an NPC's write is unknown
export const LIVING = { saveMs: 60_000, ownerCheckMs: 5_000, behindSaves: 2, behindMs: 150_000,   // PL-05-06: the world's saving is behind after this many saves in a row that were not whole, or this long without a whole one
   maxRowBytes: 2 * 1024 * 1024 };
/* Systems whose row stands on its own (words, membership, clocks). When a realm's combined save is refused because of what is in
   it, each of these is written by itself, so one row can hold back only itself. Everything else, and any system not named here,
   holds creatures, goods or gold that pass from one system to another in memory: those rows are written together or not at all. */
export const OWN_ROW = new Set(['boards', 'guilds', 'banner', 'contracts', 'herald', 'escorts', 'vendors', 'houseclock', 'housedebts', 'warband']);
/* the database refused what a row holds (SQLSTATE class 22 data, 23 constraint, 54 limits), as opposed to not answering */
const refusedData = (e: unknown) => /^(22|23|54)/.test(String((e as { code?: unknown })?.code ?? ''));
type Log = (level: 'info' | 'warn' | 'error' | 'fatal', msg: string, extra?: Record<string, unknown>) => void;
interface RealmLife { realmId: string; epoch: number; away: number; systems: WorldSystem[]; last: Map<string, string>; pending: SaveRow[]; fresh: string[]; rejected: string[]; held: Set<string> }

/* the realm's actor id counter and the combat and loot dice */
export function coreSystem(world: World, realmId: string): WorldSystem {
  return { key: 'core', version: 1,
    restore(saved) {
      if (!saved) return; const d = saved.data;
      if (saved.version !== 1 || !d || typeof d !== 'object' || !d.ids || !Number.isSafeInteger(d.ids.next) || d.ids.next < 1) throw new Error('core row: bad id counter');
      world.restoreCore(realmId, { ids: { next: d.ids.next } });
      if (Number.isFinite(d.dice)) world.setDice(d.dice >>> 0);
    },
    snapshot: () => ({ ids: world.coreOf(realmId).ids.save(), dice: world.dice() }) };
}
/* the realm's creatures: restored or filled from the spawners, settled while nobody is near, saved creature by creature */
export function populationSystem(world: World, realmId: string, note: (what: string, extra: Record<string, unknown>) => void = () => {}): WorldSystem {
  const p = world.openRealm(realmId, false);
  world.shrineIslands();   // walked once at start, not in the tick of the first death
  if (!p) throw new Error('the world has no creatures: nothing to keep alive');
  return { key: 'population', version: 1,
    restore(saved, away) {
      if (!saved) { p.clear(); p.fill(); world.stats.creatures = world.creatureCount(); note('population filled from the spawners', { realm: realmId, creatures: p.creatures.size }); return; }   // stats.creatures is otherwise only refreshed by a tick: /api/ready right after boot read 0
      if (saved.version !== 1) throw new Error('population row: unknown version ' + saved.version);
      const r = p.unpack(saved.data as PopulationSave, away); world.freshBags(realmId); world.stats.creatures = world.creatureCount();   // MP-05-08b: restored packs get new item ids
      note('population restored', { realm: realmId, creatures: p.creatures.size, restored: r.restored, dropped: r.dropped, why: r.why, respawnedWhileAway: r.owed, awayS: Math.round(away) });
    },
    pulse(dt) { p.settle(dt); },
    snapshot: () => p.pack() };
}
export const defaultSystems = (world: World, realmId: string, note?: (what: string, extra: Record<string, unknown>) => void, now?: () => number): WorldSystem[] =>
  /* MP-05-09f: the dug treasure chests before the ground (their open loot finds them) */
  [coreSystem(world, realmId), populationSystem(world, realmId, note)].concat(world.chestsOn ? [treasureSystem(world, realmId, note)] : [], [groundSystem(world, realmId, now, note)], world.gatherOn ? [resourcesSystem(() => world.nodesOf(realmId), () => world.now, note)] : [], world.pursesOf(realmId) ? [pursesSystem(() => world.pursesOf(realmId), note)] : [], world.marketOf(realmId) ? [marketSystem(() => world.marketOf(realmId), () => world.shopPostsOf(realmId), note)] : [], world.folk.get(realmId)?.merchant ? [merchantSystem(() => world.folk.get(realmId)?.merchant || null, note)] : [], world.folk.get(realmId)?.merchant?.data.raid && world.combatOn ? [raidsSystem(() => world.raidsOf(realmId), note)] : [], world.aftermathOn ? [aftermathSystem(() => world.aftermathOf(realmId), note)] : [], world.advsOf(realmId) ? [adventurersSystem(() => world.advsOf(realmId), note)] : [], [guildsSystem(() => world.guildsOf(realmId), note), bannerSystem(() => world.bannerOf(realmId), note, g => world.guildsOf(realmId).byId.has(g))], world.boardsOn ? [boardsSystem(() => world.rules, () => world.boardsOf(realmId), note, () => world.wall())] : [], world.boardsOn && world.rules && world.rules.CONTRACT ? [contractsSystem({ book: () => world.contractsOf(realmId), restore: d => world.restoreContracts(realmId, d), freeze: d => world.freezeContracts(realmId, d), pulse: () => world.contractPulse(realmId) }, note)] : [], world.heraldOn ? [heraldSystem(() => world.heraldOf(realmId), () => world.folk.get(realmId)?.roadlife?.criers.map(c => c.town) ?? [], note)] : [], world.boardsOn ? [escortsSystem(() => world.rules, () => world.escorts, () => world.escortRows(realmId), realmId, () => world.wall(), note, w => world.claims.held(realmId, 'escorts', w))] : [], world.fixturesOn ? [fixturesSystem({ list: () => world.fixturesOf(realmId), now: () => world.now, wall: () => world.wall(), held: w => world.claims.held(realmId, 'fixtures', w) }, note)] : [], [vendorsSystem({ book: () => world.vendorsOf(realmId), restore: d => world.restoreVendors(realmId, d), freeze: d => world.freezeVendors(realmId, d), pulse: () => world.vendorPulse(realmId) }, note), houseClockSystem(world, realmId), houseDebtsSystem(world, realmId), wildCampsSystem(() => world.wildCampsOf(realmId), note)], world.warbandOn ? [warbandSystem(() => world.warbandOf(realmId), note)] : []);   // MP-08h-05: the houses' upkeep clock   // UOR-4a: player vendors   // UOR-9b: the notice boards   // BW-03: the banner war   // MP-08c: the guilds   // MP-04-04d: the wandering adventurers   // D-03: the shops' purses; MP-04-01: the living market; MP-04-01b: the travelling merchant

export class Living {
  readonly realms = new Map<string, RealmLife>();
  stats = { realms: 0, pulses: 0, pulseMs: 0, maxPulseMs: 0, saves: 0, rowsSaved: 0, bytesSaved: 0, lastSaveAt: 0, saveErrors: 0, restoreErrors: 0, skippedRows: 0, fenced: false,
    lastWholeAt: 0, notWhole: 0, late: [] as string[],   // PL-05-06: the last save with every system's row in it, the saves since then that were not, and the rows the last one left out
    atOnce: 0, atOnceSkipped: 0 };   // MP-02-02: world rows written inside a character's item transaction, and the times that could not be done
  private timer: NodeJS.Timeout | null = null;
  private startedAt = 0;
  private ownerTimer: NodeJS.Timeout | null = null;
  private checking: Promise<void> | null = null;
  private fencedHooks: ((why?: string) => void)[] = [];
  private saving: Promise<void> | null = null;
  private now: () => number; private log: Log;
  /* every write waits its turn behind the ones asked for before it (the gateway's save queue; alone, it runs at once) */
  private queue: (job: () => Promise<void>) => Promise<void>;
  /* MP-02-04: the economy journal. The ground's own rows (loot, decay) are taken at the instant the ground is snapshotted and
     written in the same transaction as that ground row; given back if the write fails */
  ledger: Ledger | null = null;
  constructor(private world: World, private store: WorldStore, opts: { now?: () => number; log?: Log; queue?: (job: () => Promise<void>) => Promise<void> } = {}) {
    world.guildsLive = true; world.vendorsLive = true; world.contractsLive = true;   // SBX-4: a contract's gold rides its character's writes with the 'contracts' row
      // UOR-4a: a vendor's changes ride its dealer's writes with the 'vendors' row   // MP-08c: a founding's gold and guild row are written together by this world's writes
    this.now = opts.now || Date.now; this.queue = opts.queue || (job => job()); this.log = opts.log || ((level, msg, extra) => { if (level !== 'info') console.error('living world: ' + msg, extra || ''); });
  }

  /* make and restore the realms. Throws if a realm's rows cannot be read: the caller must not start the world. */
  async boot(realmIds: string[], make: (realmId: string) => WorldSystem[] = id => defaultSystems(this.world, id, (what, extra) => this.log('info', what, extra), this.now)) {
    for (const realmId of realmIds) {
      if (this.realms.has(realmId)) continue;
      const claim = await this.store.claim(realmId), rows = await this.store.load(realmId);
      const byKey = new Map(rows.map(r => [r.key, r])), away = claim.savedAt === null ? 0 : Math.max(0, (this.now() - claim.savedAt) / 1000);
      const life: RealmLife = { realmId, epoch: claim.epoch, away, systems: make(realmId), last: new Map(), pending: [], fresh: [], rejected: [], held: new Set() };
      const keys = new Set<string>();
      for (const s of life.systems) {
        if (!/^[a-z][a-z0-9_-]{0,39}$/.test(s.key) || keys.has(s.key)) throw new Error('world system key ' + s.key + ' is not valid or is used twice');
        keys.add(s.key);
        const row = byKey.get(s.key) || null;
        if (row) {
          try { s.restore({ version: row.version, data: row.data }, away); continue; }
          catch (e) {
            this.stats.restoreErrors++; life.rejected.push(s.key);
            life.pending.push({ key: s.key + '.rejected', version: row.version, json: dbJson(row.data) });
            this.log('error', 'a world system could not be restored; it starts fresh and its row is kept as ' + s.key + '.rejected', { realm: realmId, system: s.key, err: (e as Error).message });
          }
        }
        s.restore(null, 0); life.fresh.push(s.key);
      }
      this.realms.set(realmId, life); this.stats.realms = this.realms.size;
      this.log('info', 'realm booted', { realm: realmId, epoch: life.epoch, awayS: Math.round(away), fresh: life.fresh, rejected: life.rejected });
    }
    this.world.living = this;
  }

  /* the world pulse (World.step, every PULSE_TICKS): one failing system is skipped and counted, never the others */
  pulse(dt: number) {
    const t0 = performance.now();
    for (const life of this.realms.values()) for (const s of life.systems) if (s.pulse) this.world.guard('pulse:' + s.key, () => s.pulse!(dt));
    const ms = performance.now() - t0; this.stats.pulses++; this.stats.pulseMs += ms; if (ms > this.stats.maxPulseMs) this.stats.maxPulseMs = ms;
  }

  /* write what changed. Snapshots are taken together, so a realm's systems agree with each other, when the write's turn in the
     queue comes (MP-02-03): a write queued earlier has committed or failed by then, so the snapshot knows which items in transit
     are the ground's (World.settling) and never writes the ground ahead of a character's items. life.last is what was last handed to the queue for each row (forgotten again if that write fails),
     so an unchanged row is not written twice. A failed write is counted and tried again at the next save; nothing here ever
     throws into the caller. */
  save(): Promise<void> {
    if (!this.saving) this.saving = this.saveNow().catch(e => { this.stats.saveErrors++; this.log('error', 'saving the world failed', { err: (e as Error).message }); }).finally(() => { this.saving = null; });
    return this.saving;
  }
  /* one system's snapshot as JSON; null if it failed or is over the row limit (the row in the database stays as it was) */
  private take(life: RealmLife, s: WorldSystem, ctx?: SnapCtx): string | null {
    const out: { json?: string } = {};
    this.world.guard('snapshot:' + s.key, () => { out.json = dbJson(s.snapshot(ctx)); });
    if (out.json === undefined) return null;
    if (Buffer.byteLength(out.json) > LIVING.maxRowBytes) { this.stats.skippedRows++; this.log('error', 'a world system snapshot is over the row limit and was not saved', { realm: life.realmId, system: s.key, bytes: Buffer.byteLength(out.json) }); return null; }
    return out.json;
  }
  private forget(life: RealmLife, rows: Map<string, string>) { for (const [k, j] of rows) if (life.last.get(k) === j) life.last.delete(k); }
  private async saveNow() {
    if (this.stats.fenced) return;
    const waits: Promise<void>[] = [];
    for (const life of this.realms.values()) {
      waits.push(this.queue(async () => {
        if (this.stats.fenced) return;
        const pend = life.pending.splice(0, life.pending.length), rows: SaveRow[] = pend.slice(), mine = new Map<string, string>();
        let journal: Entry[] = [], vjournal: Entry[] = []; const skipped: string[] = [];
        for (const s of life.systems) {
          if ((s.key === 'ground' || s.key === 'treasure') && life.held.size) continue;   // holdGround: the last committed ground stays (and its journal rows wait with it); QA-024: the dug chests stay with it
          const json = this.take(life, s);
          if (json === null) skipped.push(s.key);
          if (json !== null && s.key === 'ground' && this.ledger) journal = this.ledger.takeGround(life.realmId);   // what this ground row holds
          if (json === null || life.last.get(s.key) === json) continue;
          if (s.key === 'vendors' && this.ledger) vjournal = this.ledger.takeSys(life.realmId, 'vendors');   // UOR-4a: the wages this row holds
          rows.push({ key: s.key, version: s.version, json }); mine.set(s.key, json); life.last.set(s.key, json);
        }
        const at = this.now();
        let ok: boolean;
        try { ok = await this.store.save(life.realmId, life.epoch, rows, at, journal.concat(vjournal)); }
        catch (e) {
          this.stats.saveErrors++;
          if (refusedData(e) && rows.length > 1) return this.saveApart(life, rows, new Set(pend), at, journal, vjournal, e as Error, skipped);
          this.whole(at, rows.map(x => x.key).concat(skipped), true); this.forget(life, mine); life.pending.unshift(...pend); if (this.ledger) { this.ledger.putBackGround(life.realmId, journal); this.ledger.putBackSys(life.realmId, 'vendors', vjournal); } this.log('error', 'saving a realm failed; it is tried again at the next save', { realm: life.realmId, err: (e as Error).message }); return; }
        if (!ok) { this.forget(life, mine); this.fence(life.realmId, 'world save refused'); return; }
        if (this.ledger) this.ledger.written(journal.length + vjournal.length);
        this.whole(at, skipped);
        this.stats.saves++; this.stats.rowsSaved += rows.length; this.stats.lastSaveAt = at; for (const r of rows) this.stats.bytesSaved += Buffer.byteLength(r.json);
      }));
    }
    await Promise.all(waits);
  }
  /* PL-05-06: how a save ended (late: the systems whose rows did not go in), and whether saving is behind: what /api/ready and the
     realm watch report. It never changes the answer's status: a host that took the realm out of routing would only make it worse */
  private whole(at: number, late: string[], failed = late.length > 0) { this.stats.late = late; if (failed) this.stats.notWhole++; else { this.stats.notWhole = 0; this.stats.lastWholeAt = at; } }
  behind() {
    const since = this.stats.lastWholeAt || this.startedAt, sinceWholeMs = since ? Math.max(0, this.now() - since) : 0;
    return { sinceWholeMs, notWhole: this.stats.notWhole, late: this.stats.late, behind: this.stats.notWhole >= LIVING.behindSaves || (!!this.timer && sinceWholeMs > LIVING.behindMs) };
  }
  /* the combined save was refused for what a row holds: the same snapshots again, in parts (OWN_ROW). The id counter goes first,
     alone: every other row may name ids it has handed out. The realm's last-saved moment is the goods and creatures' (they catch
     up on the time away), so it moves only if they went in. A part that is refused is logged by name and tried again at the next
     save, with its journal rows; the others are in. */
  private async saveApart(life: RealmLife, rows: SaveRow[], pend: Set<SaveRow>, at: number, journal: Entry[], vjournal: Entry[], first: Error, skipped: string[]) {
    const core = rows.filter(r => r.key === 'core'), own = rows.filter(r => pend.has(r) || OWN_ROW.has(r.key)), rest = rows.filter(r => !core.includes(r) && !own.includes(r));
    const parts = [core, rest, ...own.map(r => [r])].filter(p => p.length), late: string[] = []; let stop = false, wroteG = !rest.length, wroteV = false;
    for (const part of parts) {
      const g = part === rest, v = part[0].key === 'vendors' && !pend.has(part[0]), j = g ? journal : v ? vjournal : [];
      let ok = false, err: Error | null = null;
      if (!stop) try { ok = await this.store.save(life.realmId, life.epoch, part, at, j, wroteG || g); if (!ok) { stop = true; this.fence(life.realmId, 'world save refused'); } } catch (e) { err = e as Error; if (part === core || !refusedData(e)) stop = true; }
      if (ok) {
        if (g) wroteG = true; if (v) wroteV = true;
        if (this.ledger) this.ledger.written(j.length);
        this.stats.rowsSaved += part.length; for (const r of part) this.stats.bytesSaved += Buffer.byteLength(r.json);
        continue;
      }
      for (const r of part) { late.push(r.key); if (pend.has(r)) life.pending.push(r); else if (life.last.get(r.key) === r.json) life.last.delete(r.key); }
      if (err) this.log('error', 'a part of the realm could not be saved; it is tried again at the next save', { realm: life.realmId, systems: part.map(r => r.key), err: err.message });
    }
    if (this.ledger) { if (!wroteG || !rest.length) this.ledger.putBackGround(life.realmId, journal); if (!wroteV) this.ledger.putBackSys(life.realmId, 'vendors', vjournal); }
    this.whole(at, late.concat(skipped));
    this.log('warn', 'a realm was saved in parts', { realm: life.realmId, late, err: first.message });
  }
  /* rule 7 (MP-02-02): the rows of these systems as they are this instant, to be written inside a character's item transaction
     (Characters.saveInventory). write() runs in that transaction under the realm's epoch and throws (FencedError) if this
     process has been replaced, so the items are not written either; done() and failed() report how the transaction ended.
     null: there is nothing to write with (no such realm, fenced, or a snapshot failed), and the caller saves the items alone. */
  capture(realmId: string, keys: string[], ctx?: SnapCtx): WorldRows | null {
    const life = this.realms.get(realmId); if (!life || this.stats.fenced) return null;
    if (life.held.has(NPC_UNSURE) && keys.includes('ground')) return null;   // whether an NPC's move committed is not known yet: no ground is written over it (Gateway.npcWrite)
    if (keys.includes('ground') && !keys.includes('treasure')) keys = keys.concat('treasure');   // QA-024 (#506): the dug chests go with the ground (a dug map's chest, an opened one's loot: kind 'h')
    const systems = keys.map(k => life.systems.find(x => x.key === k)).filter((s): s is WorldSystem => !!s);
    if (!systems.length) return null;
    /* MP-02-03: the rows are snapshotted when the write's turn comes (snap, called by the gateway at the same instant as the
       character's own items), not when it was asked for; write() snapshots itself if snap was not called. A failed snapshot
       throws, and the character's items are not written either (fail closed). */
    let rows: SaveRow[] | null = null; const mine = new Map<string, string>(); let journal: Entry[] = [], vjournal: Entry[] = [];
    const snap = () => {
      if (this.stats.fenced) throw new Error('this process no longer owns the realm');
      const out: SaveRow[] = [];
      for (const s of systems) {
        const json = this.take(life, s, ctx); if (json === null) { this.stats.atOnceSkipped++; throw new Error('a world system could not be snapshotted (failed or over the row limit): ' + s.key); }
        out.push({ key: s.key, version: s.version, json }); mine.set(s.key, json);
      }
      for (const [k, j] of mine) life.last.set(k, j);
      if (this.ledger && systems.some(s => s.key === 'ground')) journal = this.ledger.takeGround(realmId);   // MP-02-04: the ground's rows go with this ground row
      if (this.ledger && systems.some(s => s.key === 'vendors')) vjournal = this.ledger.takeSys(realmId, 'vendors');   // UOR-4a: the wages go with the vendors row
      rows = out;
    };
    return {
      snap,
      write: async c => {
        if (!rows) snap();
        try { await this.store.saveIn(c, realmId, life.epoch, rows!, journal.concat(vjournal)); }
        catch (e) { if (isFenced(e)) this.fence(realmId, 'a ground write was refused'); throw e; }
      },
      done: () => { const list: SaveRow[] = rows || []; if (this.ledger) this.ledger.written(journal.length + vjournal.length); journal = []; vjournal = []; this.stats.atOnce++; this.stats.rowsSaved += list.length; for (const r of list) this.stats.bytesSaved += Buffer.byteLength(r.json); },
      failed: () => { this.forget(life, mine); if (this.ledger) { this.ledger.putBackGround(realmId, journal); this.ledger.putBackSys(realmId, 'vendors', vjournal); } journal = []; vjournal = []; } };
  }
  /* MP-02-02: while a character's ground write is waiting to be retried, the world save keeps the realm's last committed
     ground row (it would otherwise run ahead of that character's items: the known split-stack dupe, MP-02-03) */
  holdGround(realmId: string, characterId: string, on: boolean) {
    const life = this.realms.get(realmId); if (!life) return;
    if (on) life.held.add(characterId); else life.held.delete(characterId);
  }
  /* the last save of a process (shutdown): after any save already on its way, so the final state is the one written */
  async flush() { if (this.saving) await this.saving; await this.save(); }

  /* MP-02-01 fencing. fenceFor: the realm and epoch a character or item write must carry (null: this process does not own
     that realm, so it must not write it). fence: this process has lost a realm; it stops for good. */
  fenceFor(realmId: string): Fence | null { const l = this.realms.get(realmId); return l && !this.stats.fenced ? { realmId, epoch: l.epoch } : null; }
  fence(realmId: string, why: string, msg?: string) {
    if (this.stats.fenced) return;
    this.stats.fenced = true; this.stop();
    this.log('fatal', msg || 'another server process has taken this realm (a newer epoch): this one stops serving players and saving, and must be stopped', { realm: realmId, epoch: this.realms.get(realmId)?.epoch, why });
    for (const fn of this.fencedHooks) { try { fn(msg); } catch (e) { this.log('error', 'a fencing listener failed', { err: (e as Error).message }); } }
  }
  whenFenced(fn: (why?: string) => void) { this.fencedHooks.push(fn); if (this.stats.fenced) fn(); }
  /* the periodic owner check: one primary-key read per realm. A database that cannot be read is not a takeover: it is logged
     and checked again next time (the writes themselves stay fenced in the database either way). */
  checkOwner(): Promise<void> {
    if (!this.checking) this.checking = (async () => {
      for (const life of this.realms.values()) {
        if (this.stats.fenced) return;
        let ok: boolean;
        try { ok = await this.store.owns(life.realmId, life.epoch); }
        catch (e) { this.log('warn', 'checking the realm owner failed; checked again shortly', { realm: life.realmId, err: (e as Error).message }); continue; }
        if (!ok) { this.fence(life.realmId, 'owner check'); return; }
      }
    })().finally(() => { this.checking = null; });
    return this.checking;
  }
  start(ms = LIVING.saveMs) {
    if (this.stats.fenced) return;
    if (!this.startedAt) this.startedAt = this.now();
    if (!this.timer) { this.timer = setInterval(() => { void this.save(); }, ms); this.timer.unref(); }
    if (!this.ownerTimer) { this.ownerTimer = setInterval(() => { void this.checkOwner(); }, LIVING.ownerCheckMs); this.ownerTimer.unref(); }
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; if (this.ownerTimer) clearInterval(this.ownerTimer); this.ownerTimer = null; }
  /* for /api/ready */
  info() {
    return Object.assign({}, this.stats, { pulseMs: Math.round(this.stats.pulseMs * 100) / 100, maxPulseMs: Math.round(this.stats.maxPulseMs * 100) / 100,
      realm: [...this.realms.values()].map(l => ({ id: l.realmId, epoch: l.epoch, awayS: Math.round(l.away), systems: l.systems.map(s => s.key), fresh: l.fresh, rejected: l.rejected })) });
  }
}
