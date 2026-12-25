/* Server Living World step 3 / MP-02-02 — bodies and the ground through a restart (docs/server/LIVING_WORLD.md).
   What lies on the ground is the world's own state: a creature's remains with their loot, a dead character's body with its
   belongings, piles of dropped items (server/src/world/items.ts, world.ts addRemains). This is the WorldSystem that keeps
   them through a restart, one row per realm in game.world_state under the key 'ground' (no new table, no migration):
     · snapshot: every remains as one short row: its stable id ('corpse:12', 'pile:40', rule 8), where it lies, the second of
       the world clock it decays at, and its items by their server ids (the same UUIDs game.items uses);
     · restore: the rows are put back as they were, under the same ids, with the same items and quantities. Decay timers
       resume: the time the server was down does not count (left = decay second − the second of the last save), so a pile
       with 3 minutes left at shutdown has 3 minutes left after the restart. A character's body always gets at least
       GROUND.bodyGrace seconds after a restart, so its owner can reach it;
     · no pulse: the only life of the ground is each remains' own timer, checked in the world tick (World.decayStep), whether or
       not a character is near. When remains decay with items in them, that is a recorded sink (World.onGroundSink, logged).
   Rule 7 (a character's property is written at once) is the part that keeps items from being duplicated or lost. Whenever
   something passes between a character and the ground — a drop, a take, a death — the world asks for the ground row to be
   written in the same database transaction as that character's items (World.onInventory with ground = true, Living.capture,
   Characters.saveInventory), under the realm's epoch (MP-02-01). Either both are written or neither is. World saves and
   item saves run in the gateway's one ordered queue, so the database only ever moves from one moment to a later one.
   Remains nobody has touched yet are world-owned: they are written with the next world save and a crash can lose up to a
   minute of them, never anything a character held.
   On restore, an item id seen twice on the ground is kept once; auditGround (at boot, before anyone joins) removes from the
   ground any item a character also holds: the character's copy is the property.
   No rule is re-implemented here: items are checked by the shared rules (the adapter's checkStoredItem), and decay times are
   the ones the world already uses. */
import { CHEST } from './chests';
import adapter = require('../../../shared/game-rules-adapter');
import type { World, SnapCtx, Taken } from './world';
import type { WorldSystem } from './living';
import { CLOCK_EPOCH_MS } from './creatures';
import { ITEMS, PILE_KINDS, pileKindOf, publicItem, type PileKind, type Fig, cleanFig } from './items';
import { GM_EVENT } from '../gm/events';   // QA-1812: an event chest keeps its own lifetime through a restart
import { shipRow, shipFromRow, SHIPS, type ShipRow } from './ships';   // UOR-6 step 2: ships are ground (row kind 's')
import HS = require('../../../shared/housing');   // owner call 2026-12-13: a fallen house's ruins (HS.RUINS_LIFE_S)
import WP = require('../../../shared/wildplaces');   // a wild place's cache lies WP.CFG.life

export const GROUND = {
  budget: 1_500_000,   // bytes of a saved row (the limit is LIVING.maxRowBytes, 2 MB); over it the newest untouched creature remains wait
  bodyGrace: 300,      // seconds a character's body lasts at least after a restart
  maxItems: 1000,      // items read back for one remains: above anything a pile (ITEMS.pileCap) or a body can hold
};
export type GroundItem = [sid: string, itemDef: string, qty: number, props?: Record<string, unknown>];
/* k: 'c' a creature's remains, 'b' a character's body, 'p' a pile, 'h' an open chest's loot (MP-05-09b; ch: the chest's
   tile 'x,y'). u: the world-clock second it decays at */
export interface GroundRow { id: string; k: 'c' | 'b' | 'p' | 'h' | 's'; sh?: ShipRow; ch?: string; x: number; y: number; s: number; u: number; n: string; m?: string; o?: string; on?: string; by?: string; fg?: Fig; sk?: 1; pk?: PileKind; kp?: string[]; wr?: Record<string, string>; it: GroundItem[] }   // pk: a pile's kind (QA-1812, items.ts PileKind; absent on older rows). sk: a creature's remains already carved (MP-05-04b)
export interface GroundSave { v: 1; rows: GroundRow[] }
export interface GroundRestore { restored: number; items: number; decayed: number; dropped: number; why: Record<string, number> }

const r3 = (v: number) => Math.round(v * 1000) / 1000;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ID = /^(corpse|pile|ship):[1-9]\d{0,14}$/;
const NO_PROP = new Set(['uid', 'sid', 'id', 'qty', '__proto__', 'constructor', 'prototype']);
/* the longest a pile of a kind lies (a bound on a saved decay second): each kind keeps its own lifetime through a restart */
export function pileLifeMost(pk: PileKind): number {
  if (pk === 'ruins') return Math.max(ITEMS.pileLife, HS.RUINS_LIFE_S);   // owner call 2026-12-13: ruins lie an hour
  if (pk === 'gm') return Math.max(ITEMS.pileLife, GM_EVENT.chestLife);
  if (pk === 'rare') return Math.max(ITEMS.pileLife, adapter.load().SF.RARES.SPAWN.life);   // a rare spot's find lies a day (src/furniture.js RARE.SPAWN)
  if (pk === 'cache') return Math.max(ITEMS.pileLife, WP.CFG.life);   // a wild place's cache (shared/wildplaces.js)
  return ITEMS.pileLife;
}
/* what a body wore (slot to item id), as far as those items are still on it; undefined when none is */
function wornOn(worn: unknown, has: (sid: string) => boolean): Record<string, string> | undefined {
  if (!worn || typeof worn !== 'object' || Array.isArray(worn)) return undefined;
  const out: Record<string, string> = {}; let n = 0;
  for (const s of adapter.load().SF.EQ.SLOT_IDS as string[]) { const sid = Object.hasOwn(worn, s) ? (worn as Record<string, unknown>)[s] : undefined; if (typeof sid === 'string' && has(sid)) { out[s] = sid; n++; } }
  return n ? out : undefined;
}
const packItem = (it: any): GroundItem => { const p = publicItem(it); return Object.keys(p.props).length ? [p.id, p.itemDef, p.qty, p.props] : [p.id, p.itemDef, p.qty]; };
/* the world clock, in whole seconds (the same clock the creatures use) */
export const worldSecond = (ms: number) => Math.round((ms - CLOCK_EPOCH_MS) / 1000);

/* the realm's ground as its saved row. wt: the world clock now, in seconds.
   MP-02-03: items in transit (World.settling: dropped, or left on a body, by a character whose write has not committed yet)
   are written only in that character's own transaction (ctx.writer); every other snapshot leaves them out, as if they were
   still with the character, which is where the database has them. A pair write (MP-06-02) holds two characters' items: the
   second (ctx.with) counts as the writer does. ctx.mark is set to the world mark of this snapshot. */
export function packGround(world: World, realmId: string, wt: number, ctx: SnapCtx = {}): GroundSave {
  const rows: GroundRow[] = [], creature: GroundRow[] = []; let items = 0;
  ctx.mark = world.mark();
  const transit = world.settling, writer = ctx.writer, also = ctx.with;
  const mine = (by: string) => by === writer || (also !== undefined && by === also);
  const shown = (it: any) => { const t = transit.size ? transit.get(it.sid) : undefined; return !t || mine(t.by); };
  /* MP-02-06: what others have taken but not yet written goes back where it lay (World.taken), the part taken added to what is
     left of its stack, or the stack itself, or the whole remains if it is gone from memory (an emptied pile, a decayed body) */
  const back = new Map<string, Taken[]>();
  for (const t of world.takenBack(realmId, writer, also)) {
    if (t.own !== undefined) continue;   // taken back from its own drop or body before that was written: the database still has it with the taker (one taken and then left on a body by a death is put back: the ground had it)
    let l = back.get(t.rid); if (!l) back.set(t.rid, l = []); l.push(t);
  }
  const putBack = (list: any[], taken: Taken[]) => {
    const out = list.slice();
    for (const t of taken) { const i = out.findIndex(x => x.sid === t.item.sid); if (i >= 0) out[i] = Object.assign({}, out[i], { qty: out[i].qty + t.item.qty }); else out.push(t.item); }
    return out;
  };
  /* UOR-6: a ship (row kind 's', her hold the items). One being placed is in transit like a drop (key 'ship:<id>' in settling):
     only her placer's write carries her until it commits, as her deed is in its saved pack until then. One dry-docked by a
     character whose write has not committed is still written by everyone else (World.docking), as her deed is not saved yet. */
  const shipRowOf = (r: any, list: any[]): GroundRow => ({ id: r.id, k: 's', x: r3(r.s.x), y: r3(r.s.y), s: r.ship.f, u: 0, n: r.name, sh: shipRow(r.ship, world.now), it: list.map(packItem) });
  for (const r of world.dockingBack(realmId, writer, also)) { const row = shipRowOf(r, r.cont.items); items += row.it.length; rows.push(row); }
  for (const r of world.remains.values()) {
    if (r.realmId !== realmId) continue;
    if (r.ship) {
      const pend = transit.size ? transit.get('ship:' + r.id) : undefined; if (pend && !mine(pend.by)) continue;
      const taken = back.get(r.id); if (taken) back.delete(r.id);
      let list = transit.size ? r.cont.items.filter(shown) : r.cont.items; if (taken) list = putBack(list, taken);
      const row = shipRowOf(r, list); items += row.it.length; rows.push(row); continue;
    }
    const taken = back.get(r.id); if (taken) back.delete(r.id);
    if (r.pile && !r.cont.items.length && !taken) continue;   // an emptied pile is already gone
    let list = transit.size ? r.cont.items.filter(shown) : r.cont.items;
    if (taken) list = putBack(list, taken);
    if (r.pile && !list.length) continue;   // nothing of it is the ground's yet
    /* the decay second is worked out once per expiry, so an unchanged remains is saved as the same row every time */
    if (r.untilOf !== r.expires) { r.until = wt + Math.round(r.expires - world.now); r.untilOf = r.expires; }
    const row: GroundRow = { id: r.id, k: r.pile ? 'p' : r.owner ? 'b' : r.chest ? 'h' : 'c', x: r3(r.s.x), y: r3(r.s.y), s: r.s.sect, u: r.until, n: r.name, it: list.map(packItem) };
    if (r.chest) row.ch = r.chest; if (r.mon) row.m = r.mon; if (r.owner) row.o = r.owner; if (r.ownerName) row.on = r.ownerName; if (r.killer) row.by = r.killer; if (r.fig) row.fg = r.fig; if (r.carved) row.sk = 1; if (r.pile && r.pk) row.pk = r.pk;
    if (r.kept) { const kp = r.kept.filter(s => row.it.some(g => g[0] === s)); if (kp.length) row.kp = kp; }   // what the NPC held as itself (npchold.ts)
    if (r.worn) { const wr = wornOn(r.worn, s => row.it.some(g => g[0] === s)); if (wr) row.wr = wr; }   // what its owner wore
    items += row.it.length; (row.k === 'c' ? creature : rows).push(row);
  }
  for (const [rid, taken] of back) {   // remains no longer in memory: the database still has them, with what was taken
    const h = taken[0].head;
    if (h.k === 's' && h.sh) { const row = shipRowOf({ id: rid, name: h.n, s: { x: h.x, y: h.y }, ship: h.sh }, putBack([], taken)); items += row.it.length; rows.push(row); continue; }   // UOR-6: a ship gone from memory (never while a take of her hold is unwritten: World.shipBusy)
    const row: GroundRow = { id: rid, k: h.k, x: r3(h.x), y: r3(h.y), s: h.s, u: wt + Math.round(h.expires - world.now), n: h.n, it: putBack([], taken).map(packItem) };
    if (h.ch) row.ch = h.ch; if (h.m) row.m = h.m; if (h.o) row.o = h.o; if (h.on) row.on = h.on; if (h.by) row.by = h.by; if (h.fg) row.fg = h.fg; if (h.k === 'p' && h.pk) row.pk = h.pk;
    if (h.wr) { const wr = wornOn(h.wr, s => row.it.some(g => g[0] === s)); if (wr) row.wr = wr; }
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
   remains or item is dropped and counted, never the rest. savedAt: the world-clock second of the last save (decay resumes
   from there). */
export function unpackGround(world: World, realmId: string, data: any, savedAt: number): GroundRestore {
  if (!data || typeof data !== 'object' || data.v !== 1 || !Array.isArray(data.rows)) throw new Error('ground row: not a list of remains');
  const rules = adapter.load(), SF = rules.SF, T = world.terrain!.world;
  const out: GroundRestore = { restored: 0, items: 0, decayed: 0, dropped: 0, why: {} }, drop = (why: string) => { out.dropped++; out.why[why] = (out.why[why] || 0) + 1; };
  const str = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max;
  const seen = new Set<string>();   // an item id is on the ground once
  let ships = 0;
  for (const row of data.rows as GroundRow[]) {
    if (!row || typeof row !== 'object' || !str(row.id, 24) || !ID.test(row.id) || !['c', 'b', 'p', 'h', 's'].includes(row.k) || (row.k === 'p') !== row.id.startsWith('pile:') || (row.k === 's') !== row.id.startsWith('ship:')) { drop('not a remains'); continue; }
    if (!Number.isFinite(row.x) || !Number.isFinite(row.y) || row.x < 0 || row.y < 0 || row.x >= T.W || row.y >= T.H) { drop('off the map'); continue; }
    if (!str(row.n, 80) || !Number.isFinite(row.u) || !Array.isArray(row.it)) { drop('not a remains'); continue; }
    if (row.k === 'b' && !str(row.o, 64)) { drop('a body without an owner'); continue; }
    if (row.k === 'c' && !(str(row.m, 40) && world.knownSpecies(row.m!))) { drop('unknown creature'); continue; }
    if (row.k === 'h' && !(str(row.ch, 16) && world.knownChest(realmId, row.ch!))) { drop('unknown chest'); continue; }   // MP-05-09b: a chest of this world, shut
    let ship: any = null;   // UOR-6: a ship never decays by the clock; her wear resumes from her saved age (downtime never counts)
    if (row.k === 's') { if (++ships > SHIPS.maxPerRealm) { drop('too many ships'); continue; } const f = shipFromRow(row.id, row.x, row.y, row.sh, world.now); if (!f.ship) { drop(f.why || 'not a ship'); continue; } ship = f.ship; }
    /* decay resumes where it stopped (bounded by the longest life of its kind); a character's body waits for its owner */
    const pk: PileKind | undefined = row.k !== 'p' ? undefined : row.pk !== undefined && (PILE_KINDS as readonly string[]).includes(row.pk) ? row.pk : pileKindOf(row.n);   // QA-1812: older rows by name
    const most = row.k === 'b' ? SF.CORPSE_LIFE : pk ? pileLifeMost(pk) :   // each pile kind keeps its own lifetime through a restart (ruins an hour, an event chest its own)
      row.k === 'h' ? CHEST.life : ITEMS.bossCorpseLife;
    const left = Math.min(most, Math.max(row.u - savedAt, row.k === 'b' ? GROUND.bodyGrace : 0));
    if (!(left > 0) && !ship) { out.decayed++; continue; }
    const items: any[] = [];
    for (const g of row.it.slice(0, GROUND.maxItems)) {
      const ok = Array.isArray(g) && typeof g[0] === 'string' && UUID.test(g[0]) && typeof g[1] === 'string' && Object.prototype.hasOwnProperty.call(SF.ITEMS, g[1])
        && rules.checkStoredItem({ item_def: g[1], qty: g[2], container: 'pack', slot: null }) === null && g[2] <= ITEMS.maxStack
        && (g[3] === undefined || (g[3] && typeof g[3] === 'object' && !Array.isArray(g[3])));
      if (!ok) { drop('bad item'); continue; }
      if (seen.has(g[0])) { drop('item id used twice'); continue; }   // never reissued: a second copy would be a duplicate
      seen.add(g[0]);
      const it: any = {}; if (g[3]) for (const k of Object.keys(g[3])) if (!NO_PROP.has(k)) it[k] = (g[3] as any)[k];
      it.id = g[1]; it.qty = g[2]; it.sid = g[0];
      items.push(it);
    }
    if (row.it.length > GROUND.maxItems) drop('too many items');
    if (row.k === 'p' && !items.length) { drop('empty pile'); continue; }
    const r = world.putRemains(realmId, { id: row.id, name: row.n, items, x: row.x, y: row.y, sect: Number.isInteger(row.s) && row.s >= 0 && row.s < 8 ? row.s : 0, life: left,
      mon: row.k === 'c' ? row.m : null, owner: row.k === 'b' ? row.o : null, ownerName: row.k === 'b' && str(row.on, 64) ? row.on : null, pile: row.k === 'p', pk, killer: str(row.by, 64) ? row.by : null, fig: row.k === 'b' ? cleanFig(row.fg) : undefined, chest: row.k === 'h' ? row.ch : undefined, ship: ship || undefined });
    if (!r) {
      // Only this row's new IDs entered items. A rejected holder must leave them available to later rows.
      for (const it of items) seen.delete(it.sid);
      drop('id used twice'); continue;
    }
    if (row.k === 'b' && Array.isArray(row.kp)) { const kp = row.kp.filter(s => items.some(i => i.sid === s)); if (kp.length) r.kept = kp; }
    if (row.k === 'b') { const wr = wornOn(row.wr, s => items.some(i => i.sid === s)); if (wr) r.worn = wr; }
    if (row.k === 'c' && row.sk === 1) r.carved = true;   // MP-05-04b: carved once, also through a restart
    out.restored++; out.items += items.length;
  }
  return out;
}

/* the realm's ground: creature remains, characters' bodies and dropped piles, through a restart */
export function groundSystem(world: World, realmId: string, now: () => number = Date.now, note: (what: string, extra: Record<string, unknown>) => void = () => {}): WorldSystem {
  return { key: 'ground', version: 1,
    restore(saved, away) {
      world.clearRemains(realmId);   // a fresh ground, and nothing half restored if an earlier try threw
      if (!saved) return;
      if (saved.version !== 1) throw new Error('ground row: unknown version ' + saved.version);
      const r = unpackGround(world, realmId, saved.data, worldSecond(now() - away * 1000));
      note('ground restored', { realm: realmId, remains: r.restored, items: r.items, decayed: r.decayed, dropped: r.dropped, why: r.why, awayS: Math.round(away) });
    },
    snapshot: (ctx?: SnapCtx) => packGround(world, realmId, worldSecond(now()), ctx) };
}

/* a boot check, after the restore and before anyone can join: an item must never be both on the ground and in a character's
   keeping. The transaction of rule 7 already guarantees it; if it is ever found anyway (a bug, a failed write followed by a
   crash, a row edited by hand), the character's copy is the property and the ground's copy goes. Returns how many items
   were taken off the ground. */
export async function auditGround(world: World, db: { query(q: string, v: unknown[]): Promise<{ rows: any[] }> }): Promise<number> {
  const sids = world.groundSids().filter(s => UUID.test(s)); if (!sids.length) return 0;
  const held = (await db.query('select id::text as id from game.items where id = any($1::uuid[])', [sids])).rows.map(r => r.id as string);
  return held.length ? world.forgetGroundItems(new Set(held)) : 0;
}
