/* Server Living World step 1 — where the world's own state is kept (docs/server/LIVING_WORLD.md, rules 6 and 10).
   game.world_state holds one row per world system per realm. The '_owner' row is the realm's epoch and the last moment a
   process saved the realm:
     · claim(realm) takes the next epoch (the process that booted the realm last owns it) and returns when the realm was last
       saved, which is how long the world was away;
     · save(realm, epoch, rows, at) writes the changed rows in one transaction, but only while the epoch is still ours: a
       process that has been replaced gets false and must stop saving (it would overwrite the newer process's world);
     · saveIn(c, realm, epoch, rows, at) writes rows inside a transaction the caller already holds (step 3, rule 7: the
       ground together with a character's items), under the same epoch check. It does not move the realm's saved_at: only a
       full world save says how long the world was away.
   MemoryWorldStore is the same contract in memory, for unit tests. */
import type { Db } from '../db/pool';
import { tx, type Tx } from '../db/pool';

export interface StateRow { key: string; version: number; data: unknown }
export interface SaveRow { key: string; version: number; json: string }
export interface Claim { epoch: number; savedAt: number | null }   // savedAt: ms, null for a realm never saved
export interface WorldStore {
  claim(realmId: string): Promise<Claim>;
  load(realmId: string): Promise<StateRow[]>;
  save(realmId: string, epoch: number, rows: SaveRow[], at: number): Promise<boolean>;
  saveIn(c: unknown, realmId: string, epoch: number, rows: SaveRow[], at: number): Promise<boolean>;
}
const OWNER = '_owner';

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
  async save(realmId: string, epoch: number, rows: SaveRow[], at: number): Promise<boolean> {
    return tx(this.db, async c => {
      const o = await c.query(`update game.world_state set saved_at = to_timestamp($3::double precision / 1000) where realm_id = $1 and key = $2 and version = $4 returning version`, [realmId, OWNER, at, epoch]);
      if (!o.rows[0]) return false;
      await this.put(c, realmId, rows, at); return true;
    });
  }
  async saveIn(c: unknown, realmId: string, epoch: number, rows: SaveRow[], at: number): Promise<boolean> {
    const t = c as Tx;   // the lock holds a newer process's claim back until this transaction is over
    const o = await t.query(`select 1 from game.world_state where realm_id = $1 and key = $2 and version = $3 for share`, [realmId, OWNER, epoch]);
    if (!o.rows[0]) return false;
    await this.put(t, realmId, rows, at); return true;
  }
  private async put(c: Tx, realmId: string, rows: SaveRow[], at: number) {
    for (const r of rows) await c.query(`insert into game.world_state (realm_id, key, version, data, saved_at) values ($1, $2, $3, $4::jsonb, to_timestamp($5::double precision / 1000))
      on conflict (realm_id, key) do update set version = excluded.version, data = excluded.data, saved_at = excluded.saved_at`, [realmId, r.key, r.version, r.json, at]);
  }
}

export class MemoryWorldStore implements WorldStore {
  readonly rows = new Map<string, Map<string, StateRow>>();
  readonly owners = new Map<string, Claim>();
  failLoad = false; failSave = false; saves = 0; atOnce = 0;
  async claim(realmId: string): Promise<Claim> {
    const had = this.owners.get(realmId), any = !!(this.rows.get(realmId) && this.rows.get(realmId)!.size);
    const c = { epoch: had ? had.epoch + 1 : 1, savedAt: had ? had.savedAt : null }; this.owners.set(realmId, c);
    return { epoch: c.epoch, savedAt: any ? c.savedAt : null };
  }
  async load(realmId: string): Promise<StateRow[]> {
    if (this.failLoad) throw new Error('the database is not reachable');
    return [...(this.rows.get(realmId) || new Map()).values()].map(r => ({ key: r.key, version: r.version, data: JSON.parse(JSON.stringify(r.data)) }));
  }
  async save(realmId: string, epoch: number, rows: SaveRow[], at: number): Promise<boolean> {
    if (this.failSave) throw new Error('the database is not reachable');
    const o = this.owners.get(realmId); if (!o || o.epoch !== epoch) return false;
    o.savedAt = at; this.saves++; this.put(realmId, rows);
    return true;
  }
  async saveIn(_c: unknown, realmId: string, epoch: number, rows: SaveRow[], _at: number): Promise<boolean> {
    if (this.failSave) throw new Error('the database is not reachable');
    const o = this.owners.get(realmId); if (!o || o.epoch !== epoch) return false;
    this.put(realmId, rows); this.atOnce++;
    return true;
  }
  private put(realmId: string, rows: SaveRow[]) {
    let m = this.rows.get(realmId); if (!m) this.rows.set(realmId, m = new Map());
    for (const r of rows) m.set(r.key, { key: r.key, version: r.version, data: JSON.parse(r.json) });
  }
}
