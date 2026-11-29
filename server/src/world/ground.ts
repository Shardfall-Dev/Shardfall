/* Server Living World step 3 — bodies and the ground (docs/server/LIVING_WORLD.md).
   What lies on the ground is the world's own state: a creature's remains with their loot, a dead character's body with its
   belongings, piles of dropped items (server/src/world/items.ts, world.ts addRemains). This is the WorldSystem that keeps
   them through a restart, one row per realm in game.world_state under the key 'ground':
     · snapshot: every remains as one short row: its stable id ('corpse:12', 'pile:40', rule 8), where it lies, the second of
       the world clock it decays at, and its items by their server ids;
     · restore: the rows are put back as they were. Decay runs on the world clock, so the time the server was down counts:
       remains and piles that ran out while it was away are gone. A character's body is the exception: its owner could not
       reach it while the server was down, so it always gets at least GROUND.bodyGrace seconds after a restart;
     · no pulse: the only life of the ground is each remains' own timer, checked once a second for the whole realm in the
       world tick (World.decayStep), whether or not a character is near.
   Rule 7 (a character's property is written at once) is the part that keeps items from being duplicated or lost. Whenever
   something passes between a character and the ground — a drop, a take, a death — the world asks for the ground row to be
   written in the same database transaction as that character's items (World.onInventory with ground = true, Living.capture,
   Characters.saveInventory). Either both are written or neither is, so a crash can never leave an item both in a backpack
   and on the ground, or in neither. Remains nobody has touched yet are world-owned: they are written with the next world
   save and a crash can lose up to a minute of them, never anything a character held.
   No rule is re-implemented here: items are made, moved and checked by the shared rules (SF.EQ, the adapter's
   checkStoredItem), and decay times are the ones the world already uses. */
import adapter = require('../../../shared/game-rules-adapter');
import type { World } from './world';
import type { WorldSystem } from './living';
import { CLOCK_EPOCH_MS } from './creatures';
import { ITEMS, publicItem, type Remains } from './items';

export const GROUND = {
  budget: 1_500_000,   // bytes of a saved row (the limit is LIVING.maxRowBytes, 2 MB); over it the newest untouched creature remains wait
  bodyGrace: 300,      // seconds a character's body lasts at least after a restart
  maxItems: 400,       // items read back for one remains
};
export type GroundItem = [sid: string, itemDef: string, qty: number, props?: Record<string, unknown>];
/* k: 'c' a creature's remains, 'b' a character's body, 'p' a pile. u: the world-clock second it decays at */
export interface GroundRow { id: string; k: 'c' | 'b' | 'p'; x: number; y: number; s: number; u: number; n: string; m?: string; o?: string; on?: string; by?: string; it: GroundItem[] }
export interface GroundSave { v: 1; rows: GroundRow[] }
export interface GroundRestore { restored: number; items: number; decayed: number; dropped: number; why: Record<string, number> }

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ID = /^(corpse|pile):[1-9]\d{0,14}$/;
const NO_PROP = new Set(['uid', 'sid', 'id', 'qty', '__proto__', 'constructor', 'prototype']);
const packItem = (it: any): GroundItem => { const p = publicItem(it); return Object.keys(p.props).length ? [p.id, p.itemDef, p.qty, p.props] : [p.id, p.itemDef, p.qty]; };

/* the realm's ground as its saved row. wt: the world clock now, in seconds */
export function packGround(world: World, realmId: string, wt: number): GroundSave {
  const rows: GroundRow[] = [], creature: GroundRow[] = []; let items = 0;
  for (const r of world.remains.values()) {
    if (r.realmId !== realmId || (r.pile && !r.cont.items.length)) continue;   // an emptied pile is already gone
    if (r.untilOf !== r.expires) { r.until = wt + Math.round(r.expires - world.now); r.untilOf = r.expires; }
    const row: GroundRow = { id: r.id, k: r.pile ? 'p' : r.owner ? 'b' : 'c', x: r3(r.s.x), y: r3(r.s.y), s: r.s.sect, u: r.until, n: r.name, it: r.cont.items.map(packItem) };
    if (r.mon) row.m = r.mon; if (r.owner) row.o = r.owner; if (r.ownerName) row.on = r.ownerName; if (r.killer) row.by = r.killer;
    items += row.it.length; (row.k === 'c' ? creature : rows).push(row);
  }
  /* the row has a size limit. What characters own or dropped always goes in (drops are bounded by ITEMS.maxPileItems);
     creature remains fill what is left, oldest first. Measured only when the ground is large enough to come near the limit. */
  if ((rows.length + creature.length) * 200 + items * 300 < GROUND.budget) return { v: 1, rows: rows.concat(creature) };
  let bytes = JSON.stringify(rows).length;
  for (const row of creature) { const b = JSON.stringify(row).length + 1; if (bytes + b > GROUND.budget) { world.stats.groundUnsaved++; continue; } rows.push(row); bytes += b; }
  return { v: 1, rows };
}

/* put a saved ground back. Throws when the row is not a ground at all (Living keeps it as 'ground.rejected'); a single bad
   remains or item is dropped and counted, never the rest. */
export function unpackGround(world: World, realmId: string, data: any, wt: number): GroundRestore {
  if (!data || typeof data !== 'object' || data.v !== 1 || !Array.isArray(data.rows)) throw new Error('ground row: not a list of remains');
  const rules = adapter.load(), SF = rules.SF, T = world.terrain!.world;
  const out: GroundRestore = { restored: 0, items: 0, decayed: 0, dropped: 0, why: {} }, drop = (why: string) => { out.dropped++; out.why[why] = (out.why[why] || 0) + 1; };
  const str = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max;
  for (const row of data.rows as GroundRow[]) {
    if (!row || typeof row !== 'object' || !str(row.id, 24) || !ID.test(row.id) || !['c', 'b', 'p'].includes(row.k) || (row.k === 'p') !== row.id.startsWith('pile:')) { drop('not a remains'); continue; }
    if (!Number.isFinite(row.x) || !Number.isFinite(row.y) || row.x < 0 || row.y < 0 || row.x >= T.W || row.y >= T.H) { drop('off the map'); continue; }
    if (!str(row.n, 80) || !Number.isFinite(row.u) || !Array.isArray(row.it)) { drop('not a remains'); continue; }
    if (row.k === 'b' && !str(row.o, 64)) { drop('a body without an owner'); continue; }
    if (row.k === 'c' && !(str(row.m, 40) && world.knownSpecies(row.m!))) { drop('unknown creature'); continue; }
    /* the world clock went on while the server was down; a character's body waits for its owner */
    const most = row.k === 'b' ? SF.CORPSE_LIFE : row.k === 'p' ? ITEMS.pileLife : ITEMS.bossCorpseLife;
    const left = Math.min(most, Math.max(row.u - wt, row.k === 'b' ? GROUND.bodyGrace : 0));
    if (!(left > 0)) { out.decayed++; continue; }
    const items: any[] = [];
    for (const g of row.it.slice(0, GROUND.maxItems)) {
      const ok = Array.isArray(g) && typeof g[1] === 'string' && Object.prototype.hasOwnProperty.call(SF.ITEMS, g[1]) && rules.checkStoredItem({ item_def: g[1], qty: g[2], container: 'pack', slot: null }) === null
        && (g[3] === undefined || (g[3] && typeof g[3] === 'object' && !Array.isArray(g[3])));
      if (!ok) { drop('bad item'); continue; }
      const it: any = {}; if (g[3]) for (const k of Object.keys(g[3])) if (!NO_PROP.has(k)) it[k] = (g[3] as any)[k];
      it.id = g[1]; it.qty = g[2]; if (typeof g[0] === 'string' && UUID.test(g[0])) it.sid = g[0];   // anything else gets a fresh server id (items.ts stamp)
      items.push(it);
    }
    if (row.k === 'p' && !items.length) { drop('empty pile'); continue; }
    const r = world.putRemains(realmId, { id: row.id, name: row.n, items, x: row.x, y: row.y, sect: Number.isInteger(row.s) && row.s >= 0 && row.s < 8 ? row.s : 0, life: left,
      mon: row.k === 'c' ? row.m : null, owner: row.k === 'b' ? row.o : null, ownerName: row.k === 'b' && str(row.on, 64) ? row.on : null, pile: row.k === 'p', killer: str(row.by, 64) ? row.by : null });
    if (!r) { drop('id used twice'); continue; }
    out.restored++; out.items += items.length;
  }
  return out;
}

/* the realm's ground: creature remains, characters' bodies and dropped piles, through a restart */
export function groundSystem(world: World, realmId: string, now: () => number = Date.now, note: (what: string, extra: Record<string, unknown>) => void = () => {}): WorldSystem {
  const wt = () => Math.round((now() - CLOCK_EPOCH_MS) / 1000);
  return { key: 'ground', version: 1,
    restore(saved, away) {
      world.clearRemains(realmId);   // a fresh ground, and nothing half restored if an earlier try threw
      if (!saved) return;
      if (saved.version !== 1) throw new Error('ground row: unknown version ' + saved.version);
      const r = unpackGround(world, realmId, saved.data, wt());
      note('ground restored', { realm: realmId, remains: r.restored, items: r.items, decayedWhileAway: r.decayed, dropped: r.dropped, why: r.why, awayS: Math.round(away) });
    },
    snapshot: () => packGround(world, realmId, wt()) };
}

/* a boot check, after the restore and before anyone can join: an item must never be both on the ground and in a character's
   keeping. The transaction of rule 7 already guarantees it; if it is ever found anyway (a bug, a row edited by hand), the
   character's copy is the property and the ground's copy goes. Returns how many items were taken off the ground. */
export async function auditGround(world: World, db: { query(q: string, v: unknown[]): Promise<{ rows: any[] }> }): Promise<number> {
  const sids = world.groundSids().filter(s => UUID.test(s)); if (!sids.length) return 0;
  const held = (await db.query('select id from game.items where id = any($1::uuid[])', [sids])).rows.map(r => r.id as string);
  return held.length ? world.forgetGroundItems(new Set(held)) : 0;
}
