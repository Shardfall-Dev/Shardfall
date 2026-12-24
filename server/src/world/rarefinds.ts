/* Rare finds as they drop (docs/design/RARE_DROPS_PLAN.md §3.2, §5.2, §8). On since 2026-12-23; idle if SF.RARES.DROPS.ON is false.
     · a spawner whose creature gave a very rare or ultra rare find runs dry for a while (DROPS.DRY). Kept in memory only: after a
       restart every spawner is fresh;
     · a very rare or ultra rare find gets its found-by line here, once, before anyone can see or take it (DROPS.sign). An ultra also
       gets its number: how many of it the realm has ever given;
     · every find is a journal row, op `rare.drop`, written with the ground row that first holds it. It carries no items and no gold,
       because the `loot` row beside it does. The realm's ultra numbers are counted back from these rows at boot, so a find that a
       crash took away takes its number with it. */
import type { Db } from '../db/pool';
import type { Ledger } from './ledger';

export type FindSource = 'kill' | 'chest' | 'treasure';
export interface FoundAt { by: { characterId: string; name: string }; source: FindSource; remains: string; x: number; y: number; mon?: string; spawner?: { key: string } }

export class RareFinds {
  private dryAt = new WeakMap<object, { high: number; half: number }>();
  private ultras = new Map<string, Map<string, number>>();
  /* the realm's ultra finds so far, by find id (countUltras) */
  restore(realmId: string, counts: Map<string, number>) { this.ultras.set(realmId, new Map(counts)); }
  /* how dry a creature's spawner is at `now` (world seconds), as SF.RARES.kill reads it */
  dry(SF: any, spawner: object | undefined, now: number): { high: boolean; half: boolean } | undefined {
    return SF.RARES.DROPS.ON && spawner ? SF.RARES.DROPS.dryOf(this.dryAt.get(spawner), now) : undefined;
  }
  /* one find, already an item with its server id in the remains that hold it */
  found(SF: any, realmId: string, it: any, o: FoundAt, now: number, ledger: Ledger | null, at = Date.now()) {
    const D = SF.RARES.DROPS; if (!D.ON || !it) return;
    const grade = D.grade(it) as number, find = D.idOf(it) as string; let no: number | undefined;
    if (grade === 3) { let m = this.ultras.get(realmId); if (!m) this.ultras.set(realmId, m = new Map()); no = (m.get(find) || 0) + 1; m.set(find, no); }
    D.sign(it, o.by.name, o.x, o.y, new Date(at).toISOString().slice(0, 10), no);
    const dry = D.dried(grade, now); if (dry && o.spawner) this.dryAt.set(o.spawner, dry);
    if (ledger) ledger.ground(realmId, { op: 'rare.drop', actor: o.by.characterId, detail: { find, tier: grade, sid: it.sid, source: o.source, remains: o.remains, x: Math.round(o.x), y: Math.round(o.y),
      ...(o.mon ? { mon: o.mon } : {}), ...(o.spawner ? { spawner: o.spawner.key } : {}), ...(no ? { no } : {}) } });
  }
}

/* how many of each ultra rare find a realm has given, from its journal */
export async function countUltras(db: Db, realmId: string): Promise<Map<string, number>> {
  const r = await db.query(`select detail->>'find' as find, count(*)::int as n from game.econ_journal where realm_id = $1 and op = 'rare.drop' and detail->>'tier' = '3' group by 1`, [realmId]);
  return new Map(r.rows.map((x: any) => [x.find as string, x.n as number]));
}
