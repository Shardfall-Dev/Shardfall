/* Server Living World step 1 — the world lives on the server, with or without players (docs/server/LIVING_WORLD.md).
   Living is the part of the world loop that is not about any one character:
     · boot(realms): every open realm is made when the server starts. Its systems are restored, in order, from
       game.world_state (server/src/world/store.ts), each told how long the world was away so it can catch up; a realm never
       saved starts fresh. A row that cannot be restored is kept as '<key>.rejected' and that system starts fresh; rows that
       cannot be read at all stop the boot (a saved world is never overwritten by a fresh one);
     · pulse(dt): every PULSE_TICKS the world loop calls each system's pulse, the abstract life of everything nobody is near;
     · save(): every SAVE_MS and at shutdown each system's snapshot is written if it changed, a realm's rows in one
       transaction, under the realm's epoch. A process that has been replaced by a newer one is fenced: it stops saving and
       /api/health turns 503.
   Since step 3 the world's writes and the characters' item writes go through one ordered queue (opts.queue, the gateway's item
   queue), and capture() hands a system's row to a character's item transaction (rule 7: what passes between a character and
   the ground is written at once, together, or not at all). So the database only ever moves from one consistent moment to a
   later one, whatever is written first.
   A living system is a WorldSystem. The rules stay in src/world.js (SIM) and the shared modules; a system here only holds
   state, asks the rules and answers restore / pulse / snapshot. Every call into a system runs through World.guard. */
import type { World, WorldRows } from './world';
import { groundSystem } from './ground';
import type { WorldStore, SaveRow } from './store';
import type { PopulationSave } from './creatures';

export interface WorldSystem {
  readonly key: string;        // the row's key in game.world_state: lower case, no '.' (reserved for '<key>.rejected')
  readonly version: number;    // the snapshot's format; restore must read every version this system has shipped, or throw
  /* saved null: a fresh world. away: seconds since the realm was last saved (0 for a fresh world). Throwing means "this row
     cannot be used": Living keeps it as '<key>.rejected' and calls restore(null, 0). */
  restore(saved: { version: number; data: any } | null, away: number): void;
  pulse?(dt: number): void;    // dt: simulation seconds since the last pulse
  snapshot(): unknown;         // plain JSON, bounded (LIVING.maxRowBytes)
}
export const LIVING = { saveMs: 60_000, maxRowBytes: 2 * 1024 * 1024 };
type Log = (level: 'info' | 'warn' | 'error' | 'fatal', msg: string, extra?: Record<string, unknown>) => void;
interface RealmLife { realmId: string; epoch: number; away: number; systems: WorldSystem[]; last: Map<string, string>; pending: SaveRow[]; fresh: string[]; rejected: string[] }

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
  if (!p) throw new Error('the world has no creatures: nothing to keep alive');
  return { key: 'population', version: 1,
    restore(saved, away) {
      if (!saved) { p.clear(); p.fill(); note('population filled from the spawners', { realm: realmId, creatures: p.creatures.size }); return; }
      if (saved.version !== 1) throw new Error('population row: unknown version ' + saved.version);
      const r = p.unpack(saved.data as PopulationSave, away);
      note('population restored', { realm: realmId, creatures: p.creatures.size, restored: r.restored, dropped: r.dropped, why: r.why, respawnedWhileAway: r.owed, awayS: Math.round(away) });
    },
    pulse(dt) { p.settle(dt); },
    snapshot: () => p.pack() };
}
export const defaultSystems = (world: World, realmId: string, note?: (what: string, extra: Record<string, unknown>) => void, now?: () => number): WorldSystem[] =>
  [coreSystem(world, realmId), populationSystem(world, realmId, note), groundSystem(world, realmId, now, note)];

export class Living {
  readonly realms = new Map<string, RealmLife>();
  stats = { realms: 0, pulses: 0, pulseMs: 0, maxPulseMs: 0, saves: 0, rowsSaved: 0, bytesSaved: 0, lastSaveAt: 0, saveErrors: 0, restoreErrors: 0, skippedRows: 0, fenced: false,
    atOnce: 0, atOnceSkipped: 0 };   // step 3: world rows written inside a character's item transaction, and the times that could not be done
  private timer: NodeJS.Timeout | null = null;
  private saving: Promise<void> | null = null;
  private now: () => number; private log: Log;
  /* every write waits its turn behind the ones asked for before it (the gateway's item queue; alone, it runs at once) */
  private queue: (job: () => Promise<void>) => Promise<void>;
  constructor(private world: World, private store: WorldStore, opts: { now?: () => number; log?: Log; queue?: (job: () => Promise<void>) => Promise<void> } = {}) {
    this.now = opts.now || Date.now; this.queue = opts.queue || (job => job()); this.log = opts.log || ((level, msg, extra) => { if (level !== 'info') console.error('living world: ' + msg, extra || ''); });
  }

  /* make and restore the realms. Throws if a realm's rows cannot be read: the caller must not start the world. */
  async boot(realmIds: string[], make: (realmId: string) => WorldSystem[] = id => defaultSystems(this.world, id, (what, extra) => this.log('info', what, extra), this.now)) {
    for (const realmId of realmIds) {
      if (this.realms.has(realmId)) continue;
      const claim = await this.store.claim(realmId), rows = await this.store.load(realmId);
      const byKey = new Map(rows.map(r => [r.key, r])), away = claim.savedAt === null ? 0 : Math.max(0, (this.now() - claim.savedAt) / 1000);
      const life: RealmLife = { realmId, epoch: claim.epoch, away, systems: make(realmId), last: new Map(), pending: [], fresh: [], rejected: [] };
      const keys = new Set<string>();
      for (const s of life.systems) {
        if (!/^[a-z][a-z0-9_-]{0,39}$/.test(s.key) || keys.has(s.key)) throw new Error('world system key ' + s.key + ' is not valid or is used twice');
        keys.add(s.key);
        const row = byKey.get(s.key) || null;
        if (row) {
          try { s.restore({ version: row.version, data: row.data }, away); continue; }
          catch (e) {
            this.stats.restoreErrors++; life.rejected.push(s.key);
            life.pending.push({ key: s.key + '.rejected', version: row.version, json: JSON.stringify(row.data) });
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

  /* write what changed. Snapshots are taken together, now, so a realm's systems agree with each other; the write itself waits
     its turn in the queue. life.last is what was last handed to the queue for each row (forgotten again if that write fails),
     so an unchanged row is not written twice. A failed write is counted and tried again at the next save; nothing here ever
     throws into the caller. */
  save(): Promise<void> {
    if (!this.saving) this.saving = this.saveNow().catch(e => { this.stats.saveErrors++; this.log('error', 'saving the world failed', { err: (e as Error).message }); }).finally(() => { this.saving = null; });
    return this.saving;
  }
  /* one system's snapshot as JSON; null if it failed or is over the row limit (the row in the database stays as it was) */
  private take(life: RealmLife, s: WorldSystem): string | null {
    const out: { json?: string } = {};
    this.world.guard('snapshot:' + s.key, () => { out.json = JSON.stringify(s.snapshot()); });
    if (out.json === undefined) return null;
    if (Buffer.byteLength(out.json) > LIVING.maxRowBytes) { this.stats.skippedRows++; this.log('error', 'a world system snapshot is over the row limit and was not saved', { realm: life.realmId, system: s.key, bytes: Buffer.byteLength(out.json) }); return null; }
    return out.json;
  }
  private forget(life: RealmLife, rows: Map<string, string>) { for (const [k, j] of rows) if (life.last.get(k) === j) life.last.delete(k); }
  private fence(life: RealmLife) {
    if (this.stats.fenced) return; this.stats.fenced = true;
    this.log('fatal', 'another server process has taken this realm (a newer epoch): this one stops saving the world and must be stopped', { realm: life.realmId, epoch: life.epoch });
  }
  private async saveNow() {
    if (this.stats.fenced) return;
    const waits: Promise<void>[] = [];
    for (const life of this.realms.values()) {
      const pend = life.pending.splice(0, life.pending.length), rows: SaveRow[] = pend.slice(), mine = new Map<string, string>();
      for (const s of life.systems) {
        const json = this.take(life, s);
        if (json === null || life.last.get(s.key) === json) continue;
        rows.push({ key: s.key, version: s.version, json }); mine.set(s.key, json); life.last.set(s.key, json);
      }
      waits.push(this.queue(async () => {
        if (this.stats.fenced) return;
        const at = this.now();
        let ok: boolean;
        try { ok = await this.store.save(life.realmId, life.epoch, rows, at); }
        catch (e) { this.stats.saveErrors++; this.forget(life, mine); life.pending.unshift(...pend); this.log('error', 'saving a realm failed; it is tried again at the next save', { realm: life.realmId, err: (e as Error).message }); return; }
        if (!ok) { this.fence(life); return; }
        this.stats.saves++; this.stats.rowsSaved += rows.length; this.stats.lastSaveAt = at; for (const r of rows) this.stats.bytesSaved += Buffer.byteLength(r.json);
      }));
    }
    await Promise.all(waits);
  }
  /* rule 7 (step 3): the rows of these systems as they are this instant, to be written inside a character's item transaction
     (Characters.saveInventory). write() runs in that transaction under the realm's epoch and throws if this process has been
     replaced, so the items are not written either; done() and failed() report how the transaction ended. null: there is
     nothing to write with (no such realm, or the snapshot failed), and the caller saves the items alone. */
  capture(realmId: string, keys: string[]): WorldRows | null {
    const life = this.realms.get(realmId); if (!life) return null;
    const rows: SaveRow[] = [], mine = new Map<string, string>();
    for (const key of keys) {
      const s = life.systems.find(x => x.key === key); if (!s) continue;
      const json = this.take(life, s); if (json === null) { this.stats.atOnceSkipped++; return null; }
      rows.push({ key, version: s.version, json }); mine.set(key, json);
    }
    if (!rows.length) return null;
    for (const [k, j] of mine) life.last.set(k, j);
    return {
      write: async c => { if (this.stats.fenced || !(await this.store.saveIn(c, realmId, life.epoch, rows, this.now()))) { this.fence(life); throw new Error('this server process no longer owns the realm ' + realmId); } },
      done: () => { this.stats.atOnce++; this.stats.rowsSaved += rows.length; for (const r of rows) this.stats.bytesSaved += Buffer.byteLength(r.json); },
      failed: () => this.forget(life, mine) };
  }
  /* the last save of a process (shutdown): after any save already on its way, so the final state is the one written */
  async flush() { if (this.saving) await this.saving; await this.save(); }
  start(ms = LIVING.saveMs) { if (!this.timer) { this.timer = setInterval(() => { void this.save(); }, ms); this.timer.unref(); } }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
  /* for /api/ready */
  info() {
    return Object.assign({}, this.stats, { pulseMs: Math.round(this.stats.pulseMs * 100) / 100, maxPulseMs: Math.round(this.stats.maxPulseMs * 100) / 100,
      realm: [...this.realms.values()].map(l => ({ id: l.realmId, epoch: l.epoch, awayS: Math.round(l.away), systems: l.systems.map(s => s.key), fresh: l.fresh, rejected: l.rejected })) });
  }
}
