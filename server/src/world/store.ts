/* Server Living World step 1 — where the world's own state is kept (docs/server/LIVING_WORLD.md, rules 6 and 10).
   game.world_state holds one row per world system per realm. The '_owner' row is the realm's epoch and the last moment a
   process saved the realm:
     · claim(realm) takes the next epoch (the process that booted the realm last owns it) and returns when the realm was last
       saved, which is how long the world was away;
     · save(realm, epoch, rows, at) writes the changed rows in one transaction, but only while the epoch is still ours: a
       process that has been replaced gets false and must stop saving (it would overwrite the newer process's world);
     · owns(realm, epoch) is the cheap periodic check (MP-02-01): false once a newer process has claimed the realm;
     · saveIn(c, realm, epoch, rows) writes rows inside a transaction the caller already holds (MP-02-02, rule 7: the ground
       together with a character's items), after assertOwner. It does not move the realm's saved_at: only a full world save
       says how long the world was away.
   Every other transaction that writes realm-owned state (characters, items, the ground with them; later the journal) starts with
   assertOwner(tx, realm, epoch) (ADR-0001). It takes the '_owner' row FOR SHARE: claim takes it FOR UPDATE, so a takeover
   waits for the writes already in flight and no write straddles it, and any write that starts after the takeover finds a
   newer epoch and throws FencedError, which rolls the whole transaction back.
   MemoryWorldStore is the same contract in memory, for unit tests. */
import type { Db, Tx } from '../db/pool';
import { tx, writeTx } from '../db/pool';
import { insertEntries, type Entry } from './ledger';

export interface StateRow { key: string; version: number; data: unknown }
export interface SaveRow { key: string; version: number; json: string }
export interface Claim { epoch: number; savedAt: number | null }   // savedAt: ms, null for a realm never saved
export interface WorldStore {
  claim(realmId: string): Promise<Claim>;
  load(realmId: string): Promise<StateRow[]>;
  /* journal (MP-02-04): the ground's economy rows, written in the same transaction as the ground row they describe */
  /* moment false: a part of a save (Living.saveApart) that does not say when the realm as a whole was last saved */
  save(realmId: string, epoch: number, rows: SaveRow[], at: number, journal?: Entry[], moment?: boolean): Promise<boolean>;
  owns(realmId: string, epoch: number): Promise<boolean>;
  saveIn(c: unknown, realmId: string, epoch: number, rows: SaveRow[], journal?: Entry[]): Promise<void>;
}
const OWNER = '_owner';

/* thrown when this process no longer owns the realm it is writing: nothing of the transaction is kept */
export class FencedError extends Error {
  readonly fenced = true;
  constructor(readonly realmId: string, readonly epoch: number) { super(`realm ${realmId}: epoch ${epoch} is no longer the owner (another server process took the realm)`); this.name = 'FencedError'; }
}
export const isFenced = (e: unknown): e is FencedError => !!e && (e as any).fenced === true;
/* the realm and the epoch a write is made under */
export interface Fence { realmId: string; epoch: number }
export async function assertOwner(c: Tx, f: Fence): Promise<void> {
  if (!f || typeof f.realmId !== 'string' || !Number.isSafeInteger(f.epoch)) throw new Error('a realm write needs its realm and epoch');
  const r = await c.query(`select 1 from game.world_state where realm_id = $1 and key = $2 and version = $3 for share`, [f.realmId, OWNER, f.epoch]);
  if (!r.rowCount) throw new FencedError(f.realmId, f.epoch);
}

export class PgWorldStore implements WorldStore {
  constructor(private db: Db) {}
  async claim(realmId: string): Promise<Claim> {
    return tx(this.db, async c => {
      const had = await c.query(`select version, saved_at from game.world_state where realm_id = $1 and key = $2 for update`, [realmId, OWNER]);
      if (!had.rows[0]) { await c.query(`insert into game.world_state (realm_id, key, version, data) values ($1, $2, 1, '{}'::jsonb)`, [realmId, OWNER]); return { epoch: 1, savedAt: null }; }
      const r = await c.query(`update game.world_state set version = version + 1 where realm_id = $1 and key = $2 returning version`, [realmId, OWNER]);
      const saved = (had.rows[0].saved_at as Date).getTime(), ever = await c.query(`select 1 from game.world_state where realm_id = $1 and key <> $2 limit 1`, [realmId, OWNER]);
      return { epoch: r.rows[0].version, savedAt: ever.rows[0] ? saved : null };
    });
  }
  async load(realmId: string): Promise<StateRow[]> {
    const r = await this.db.query(`select key, version, data from game.world_state where realm_id = $1 and key <> $2`, [realmId, OWNER]);
    return r.rows.map((o: any) => ({ key: o.key, version: o.version, data: o.data }));
  }
  async save(realmId: string, epoch: number, rows: SaveRow[], at: number, journal: Entry[] = [], moment = true): Promise<boolean> {
    return writeTx(this.db, async c => {
      /* the owner row is taken for share first and only updated last, so character writes are not held behind the upserts */
      const o = await c.query(`select 1 from game.world_state where realm_id = $1 and key = $2 and version = $3 for share`, [realmId, OWNER, epoch]);
      if (!o.rowCount) return false;
      await this.put(c, realmId, rows, at);
      await insertEntries(c, journal);
      if (moment) await c.query(`update game.world_state set saved_at = to_timestamp($3::double precision / 1000) where realm_id = $1 and key = $2 and version = $4`, [realmId, OWNER, at, epoch]);
      return true;
    });
  }
  async saveIn(c: unknown, realmId: string, epoch: number, rows: SaveRow[], journal: Entry[] = []): Promise<void> {
    const t = c as Tx;
    await assertOwner(t, { realmId, epoch });   // throws FencedError: the caller's whole transaction is rolled back
    await this.put(t, realmId, rows, Date.now());
    await insertEntries(t, journal);
  }
  private async put(c: Tx, realmId: string, rows: SaveRow[], at: number) {
    for (const r of rows) await c.query(`insert into game.world_state (realm_id, key, version, data, saved_at) values ($1, $2, $3, $4::jsonb, to_timestamp($5::double precision / 1000))
      on conflict (realm_id, key) do update set version = excluded.version, data = excluded.data, saved_at = excluded.saved_at`, [realmId, r.key, r.version, r.json, at]);
  }
  async owns(realmId: string, epoch: number): Promise<boolean> {
    const r = await this.db.query(`select 1 from game.world_state where realm_id = $1 and key = $2 and version = $3`, [realmId, OWNER, epoch]);
    return !!r.rowCount;
  }
}

export class MemoryWorldStore implements WorldStore {
  readonly rows = new Map<string, Map<string, StateRow>>();
  readonly owners = new Map<string, Claim>();
  failLoad = false; failSave = false; failOwns = false; saves = 0; atOnce = 0;
  readonly journal: Entry[] = [];   // MP-02-04: the economy rows written with the ground, in order
  async claim(realmId: string): Promise<Claim> {
    const had = this.owners.get(realmId), any = !!(this.rows.get(realmId) && this.rows.get(realmId)!.size);
    const c = { epoch: had ? had.epoch + 1 : 1, savedAt: had ? had.savedAt : null }; this.owners.set(realmId, c);
    return { epoch: c.epoch, savedAt: any ? c.savedAt : null };
  }
  async load(realmId: string): Promise<StateRow[]> {
    if (this.failLoad) throw new Error('the database is not reachable');
    return [...(this.rows.get(realmId) || new Map()).values()].map(r => ({ key: r.key, version: r.version, data: JSON.parse(JSON.stringify(r.data)) }));
  }
  async save(realmId: string, epoch: number, rows: SaveRow[], at: number, journal: Entry[] = [], moment = true): Promise<boolean> {
    if (this.failSave) throw new Error('the database is not reachable');
    const o = this.owners.get(realmId); if (!o || o.epoch !== epoch) return false;
    if (moment) o.savedAt = at; this.saves++; this.put(realmId, rows); this.keep(journal);
    return true;
  }
  async saveIn(_c: unknown, realmId: string, epoch: number, rows: SaveRow[], journal: Entry[] = []): Promise<void> {
    if (this.failSave) throw new Error('the database is not reachable');
    const o = this.owners.get(realmId); if (!o || o.epoch !== epoch) throw new FencedError(realmId, epoch);
    this.put(realmId, rows); this.keep(journal); this.atOnce++;
  }
  private keep(list: Entry[]) { const had = new Set(this.journal.map(e => e.tx)); for (const e of list) if (!had.has(e.tx)) this.journal.push(e); }
  private put(realmId: string, rows: SaveRow[]) {
    let m = this.rows.get(realmId); if (!m) this.rows.set(realmId, m = new Map());
    for (const r of rows) m.set(r.key, { key: r.key, version: r.version, data: JSON.parse(r.json) });
  }
  async owns(realmId: string, epoch: number): Promise<boolean> {
    if (this.failOwns) throw new Error('the database is not reachable');
    const o = this.owners.get(realmId); return !!o && o.epoch === epoch;
  }
}
