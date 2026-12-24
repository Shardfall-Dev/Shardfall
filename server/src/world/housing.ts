/* Player housing on the server (docs/design/HOUSING.md, docs/server/HOUSING.md).
   MP-08h-01: the world's housing mask, where a house may stand by the fixed rules (section 4.1): server/data/housing.bin.gz, one
   reason byte per tile (shared/housing.js H.R; 0: open), exported by tools/export-world.py from the game's own world
   (src/online.js onHousingSource) with its hash in resources.json `housing`.
   MP-08h-02: the houses themselves. A house is realm state with its own table (game.houses, one row per house; one house per
   account, enforced by a unique index across every realm). It is written only inside the placing character's item transaction
   (Characters.saveInventory `also`), so the deed leaves the pack in the database exactly when the house row arrives: both or
   neither. Until that write commits the house is `pending` in memory (already standing: others see it and nothing else may be
   placed over it), and every write of that character carries it again. A row the database refuses because the account already
   owns a house elsewhere (another realm, another process, at the same moment) throws HouseTaken: the world takes the house down
   and gives the deed back (World.houseRefused) before the character's items are written again. Pure helpers here; World
   (world.ts house / housePlace) applies them. */
import fs = require('node:fs');
import path = require('node:path');
import zlib = require('node:zlib');
import crypto = require('node:crypto');
import H = require('../../../shared/housing');
import COL = require('../../../shared/collision');
import LOCKS = require('../../../shared/locks');
import type { Tx, Db } from '../db/pool';
import { writeTx } from '../db/pool';
import { assertOwner, type Fence } from './store';
import { insertEntries, type Entry } from './ledger';
import { dbJson } from '../db/json';

export interface HousingMask { W: number; H: number; mask: Uint8Array; count: Record<string, number>; spots: number }

export function loadHousingMask(repoRoot: string, worldHash?: string): HousingMask {
  const dir = path.join(repoRoot, 'server', 'data');
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'resources.json'), 'utf8'));
  if (worldHash && m.world !== worldHash) throw new Error(`resources.json was exported for world ${m.world}, the terrain is ${worldHash} — run python3 tools/export-world.py`);
  const h = m.housing; if (!h) throw new Error('resources.json has no housing mask — run python3 tools/export-world.py');
  const mask = new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(dir, 'housing.bin.gz'))));
  if (crypto.createHash('sha256').update(mask).digest('hex') !== h.sha256 || mask.length !== h.W * h.H) throw new Error('server/data/housing.bin.gz does not match resources.json housing — run python3 tools/export-world.py');
  return { W: h.W, H: h.H, mask, count: h.count || {}, spots: h.spots || 0 };
}

/* why a house may not stand with this tile in its footprint or margin by the fixed rules ('ok' when it may) */
export function housingReasonAt(M: HousingMask, x: number, y: number): string {
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || y < 0 || x >= M.W || y >= M.H) return 'edge';
  return H.reasonName(M.mask[y * M.W + x]);
}

/* ---------- MP-08h-02: houses ---------- */
export interface House {
  id: string; realmId: string; plan: string; x: number; y: number; side: H.Side; name: string;
  owner: string; account: string; ownerName: string;
  lists: { coowners: string[]; friends: string[]; bans: string[]; names?: Record<string, string> };
  up: H.Upkeep; createdAt: number;
  /* MP-08h-03: the lock (keyId: what every key of this house carries; open: the owner's "doors open to all"), saved in flags */
  flags: { keyId: string; open: boolean; look?: Record<string, string> | null };   // look: the owner's choices of roof, garden, windows … (shared/housing.js H.LOOK), absent on a house as built
  /* MP-08h-03: the row's revision (rev, written with every change) and the last one the database holds (saved); dirtyBy: the
     characters whose next item writes carry the change (everyone who edited since the database last had it: a rekey's fee and the new
     lock land together, whoever edits after) */
  rev: number; saved: number; dirtyBy: Set<string>;
  /* live, never saved: the door (shut at every start, as the design wants) and when an opened one swings shut by itself */
  doorOpen: boolean; doorUntil: number; doorCd: number;
  /* not yet in the database: the character whose item write carries it, and the deed it was made from (given back if refused) */
  pending: { by: string; deed: any } | null;
  /* MP-08h-04: what the house holds (sid → thing) and, per item, the change not yet in the database: the character whose item write
     carries it (nobody else may touch that item meanwhile) and the contents revision it was made at (irev). A sid in unsaved with no
     thing left is a row to delete. */
  store: Map<string, HouseThing>; unsaved: Map<string, { by: string; rev: number; box?: string }>; irev: number;
  /* MP-08h-06: a realm write of this house is on its way (houseRealmSnap .. houseRealmWritten): it may not change hands meanwhile */
  realmBusy?: boolean;
  /* MP-08h-06 (review L1): the database holds item rows of this house the loader skipped: it may not be demolished (they would go with it) */
  held?: boolean;
  /* MP-08h-06: a transfer not yet in the database: the new owner's write carries it; if the database refuses it (their account owns a
     house elsewhere) everything goes back to prev and their new keys and the journal row go with it */
  xfer?: { by: string; at: number; tx: string | null; keys: string[]; txBy?: string; trade?: unknown; prev: { owner: string; account: string; ownerName: string; name?: string; lists: House['lists']; flags: House['flags']; rev: number } } | null;
}
/* MP-08h-04: an item in a house. st: 'down' a lock down; 'secure' a secure container (acc: who may open it); 'in' inside the secure
   container box. x, y: where it stands on the floor (an item in a container has its container's). */
export interface HouseThing { it: any; st: 'down' | 'secure' | 'in'; x: number; y: number; box?: string; acc?: H.Access }
/* what a write carries of one house item: its row as it is now (null: delete it) and the contents revision it was taken at */
export interface HouseItemWrite { house: string; realmId: string; sid: string; rev: number; row: { def: string; qty: number; props: Record<string, unknown>; st: HouseThing['st']; x: number; y: number; box?: string; acc?: H.Access } | null }
export const HOUSING = { maxPerRealm: 5000, loadLimit: 10000, itemLoadLimit: 2_000_000 };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/* thrown inside a character's item transaction when the database already holds a house for that account: nothing is written */
export class HouseTaken extends Error {
  readonly houseTaken = true;
  constructor(readonly houseId: string, readonly characterId: string) { super(`house ${houseId}: the account already owns a house (game.houses one per account)`); this.name = 'HouseTaken'; }
}
export const isHouseTaken = (e: unknown): e is HouseTaken => !!e && (e as any).houseTaken === true;

/* the walls and floor of every house standing in a realm, as shared/collision.js setHouses wants them */
export function houseShapes(list: Iterable<House>) {
  const out: { walls: number[][]; floor: number[][] }[] = [];
  for (const h of list) out.push({ walls: H.walls(h.plan, h.x, h.y, h.side, !h.doorOpen), floor: H.rects(h.plan, h.x, h.y, h.side) });   // MP-08h-03: a shut door's leaf is a wall
  return out;
}
export function applyHouses(w: COL.World, list: Iterable<House>) { return COL.setHouses(w, houseShapes(list)); }
/* the house whose footprint holds (x, y), if any */
export function houseAtPoint(list: Iterable<House>, x: number, y: number): House | null {
  const fx = Math.floor(x), fy = Math.floor(y); for (const h of list) if (H.inside(H.rects(h.plan, h.x, h.y, h.side), fx, fy)) return h; return null;
}
/* the nearest distance from (x, y) to a footprint, in metres (0 inside) */
export function footDistance(rs: H.Rect[], x: number, y: number) {
  let best = Infinity; for (const r of rs) { const dx = Math.max(r[0] - x, 0, x - r[2]), dy = Math.max(r[1] - y, 0, y - r[3]); best = Math.min(best, Math.hypot(dx, dy)); } return best;
}

/* a stored row back into a house; null (and why) when it does not fit the rules any more: such a row is left in the database,
   untouched and not served, and logged (a GM looks at it), never rewritten */
export function houseFromRow(r: any): { house: House | null; why?: string } {
  const plan = H.plan(r.plan); if (!plan) return { house: null, why: 'unknown plan ' + r.plan };
  if (plan.later) return { house: null, why: 'plan ' + r.plan + ' is not placeable in this build' };
  if (!H.SIDES.includes(r.side)) return { house: null, why: 'bad side' };
  if (!Number.isSafeInteger(r.x) || !Number.isSafeInteger(r.y)) return { house: null, why: 'bad place' };
  if (!UUID_RE.test(String(r.id)) || !UUID_RE.test(String(r.owner_id)) || !UUID_RE.test(String(r.account_id))) return { house: null, why: 'bad ids' };
  const ids = (l: unknown) => Array.isArray(l) ? [...new Set(l.filter(v => typeof v === 'string' && UUID_RE.test(v)) as string[])] : [];
  const lists = r.lists && typeof r.lists === 'object' ? r.lists : {};
  const flags = r.flags && typeof r.flags === 'object' ? r.flags : {};
  const look = H.cleanLook(String(r.plan), flags.look);   // only what the rules know: a row from before looks has none
  const keyId = LOCKS.validKeyId(flags.keyId) ? flags.keyId as string : newHouseKeyId();   // a row from before locks (MP-08h-02) gets one: no key fits it until the owner rekeys
  const co = ids(lists.coowners).slice(0, H.CAPS.coowners), fr = ids(lists.friends).slice(0, H.CAPS.friends), bn = ids(lists.bans).slice(0, H.CAPS.bans), names: Record<string, string> = {};
  const nm = lists.names && typeof lists.names === 'object' ? lists.names : {};
  for (const id of [...co, ...fr, ...bn]) if (typeof nm[id] === 'string') names[id] = H.listName(nm[id]);
  const now = Date.parse(r.created_at) / 1000 || 0, u = r.upkeep && typeof r.upkeep === 'object' && Number.isFinite(r.upkeep.due) ? r.upkeep : H.fresh(r.plan, now);
  return { house: { id: r.id, realmId: r.realm_id, plan: r.plan, x: r.x, y: r.y, side: r.side, name: H.cleanName(r.name, plan.n), owner: r.owner_id, account: r.account_id,
    ownerName: String(r.owner_name || 'Someone'), lists: { coowners: co, friends: fr, bans: bn, names }, up: u, createdAt: now, pending: null,
    flags: { keyId, open: flags.open === true, ...(look ? { look } : {}) }, rev: Number.isSafeInteger(r.rev) && r.rev >= 1 ? r.rev : 1, saved: Number.isSafeInteger(r.rev) && r.rev >= 1 ? r.rev : 1, dirtyBy: new Set<string>(), doorOpen: false, doorUntil: 0, doorCd: 0,
    store: new Map(), unsaved: new Map(), irev: 0 } };
}

/* MP-08h-05: the houses' upkeep clock, a living system (key 'houseclock', one small row per realm). Both clocks of a house (the
   weekly fee and the 90-day visit clock, docs/design/HOUSING.md 7.3) run on realm seconds: the wall clock less every second the realm
   was down. off is that sum; at boot it grows by the time since the realm's last save (Living's away), so a realm down a day gives every
   house a day back and no fee falls due for it. A crash before the next save is counted again from the same last save, never lost. */
export function houseClockSystem(world: { houseClockOff(realmId: string): number; setHouseClockOff(realmId: string, off: number): void }, realmId: string) {
  return { key: 'houseclock', version: 1,
    restore(saved: { version: number; data: any } | null, away: number) {
      if (!saved) { world.setHouseClockOff(realmId, 0); return; }
      const off = saved.data && Number.isFinite(saved.data.off) && saved.data.off >= 0 ? saved.data.off : NaN;
      if (saved.version !== 1 || !Number.isFinite(off)) throw new Error('houseclock row: bad offset');
      world.setHouseClockOff(realmId, Math.round(off + Math.max(0, away)));
    },
    snapshot: () => ({ off: world.houseClockOff(realmId) }) };
}

/* MP-08h-05 (security review M2): what fallen houses' absent owners still owe from their banks, one row per realm (key 'housedebts').
   A fall writes it with the ground; an owner coming back settles their entry, which leaves the row only with that owner's own item
   write (the snapshot of any other writer still holds it), so the bank's debit and the debt's end are saved together. */
export function houseDebtsSystem(world: { houseDebtsPack(realmId: string, writer?: string): unknown; houseDebtsRestore(realmId: string, data: any): void }, realmId: string) {
  return { key: 'housedebts', version: 1,
    restore(saved: { version: number; data: any } | null) { if (saved && saved.version !== 1) throw new Error('housedebts row: unknown version'); world.houseDebtsRestore(realmId, saved ? saved.data : null); },
    snapshot: (ctx?: { writer?: string }) => world.houseDebtsPack(realmId, ctx && ctx.writer) };
}

/* the houses table */
export interface HouseStore {
  load(realmId: string): Promise<any[]>;
  /* inside the placing character's item transaction (after the realm's owner check): the new row, or HouseTaken */
  insertIn(c: Tx, h: House): Promise<void>;
  /* how many houses the account owns in other realms (the per-account limit is checked in memory for this realm) */
  elsewhere(accountId: string, realmId: string): Promise<number>;
  /* MP-08h-03: inside a character's item transaction (realm owner checked): a standing house's name, lists and lock as they are at
     revision h.rev; a row already at that revision or newer is left alone (an older snapshot never overwrites a newer one) */
  updateIn(c: Tx, h: House): Promise<void>;
  /* MP-08h-04: every item standing in the realm's houses (never one a character also holds: the character's copy is the property) */
  loadItems(realmId: string): Promise<any[]>;
  /* MP-08h-04: inside a character's item transaction: each house item as it is now (upsert) or gone (delete). An upsert into a house
     that is not in this realm's table throws: the whole write rolls back, so the item never leaves the backpack for nowhere. */
  itemsIn(c: Tx, list: HouseItemWrite[]): Promise<void>;
  /* MP-08h-05: a write of the realm's own (the hourly upkeep pass, a house that falls), with no character in it: one transaction
     under the realm's epoch (assertOwner first: a fenced process writes nothing), fn's statements, then the journal rows */
  realmTx(fence: Fence, journal: Entry[], fn: (c: Tx) => Promise<void>): Promise<void>;
  /* MP-08h-05: inside such a transaction: a fallen house's row goes, and with it (on delete cascade) every item it held */
  fallIn(c: Tx, houseId: string, realmId: string): Promise<void>;
  /* MP-08h-06: inside the owner's item transaction: a demolished house's row goes (it held nothing: demolish needs it empty), with the
     deed and the purse's gold arriving in the same write. A retry after a lost COMMIT finds no row: harmless. */
  demolishIn(c: Tx, houseId: string, realmId: string, ownerId: string): Promise<void>;
  /* MP-08h-05: the gold in these characters' banks as the database holds it (owners who are not in the world: their bank cannot
     change until they come back) */
  bankGold(characterIds: string[]): Promise<Map<string, number>>;
}
/* MP-08h-04: a stored row back into a thing (null when it does not fit: such a row is left in the database untouched, not served) */
export function thingFromRow(r: any): { sid: string; house: string; thing: HouseThing } | null {
  if (!r || !UUID_RE.test(String(r.id)) || !UUID_RE.test(String(r.house_id))) return null;
  const st = r.state === 'down' ? 'down' : r.state === 'secure' ? (r.container ? 'in' : 'secure') : null; if (!st) return null;
  if (st === 'in' && !UUID_RE.test(String(r.container))) return null;
  if (st === 'secure' && !H.ACCESS.includes(r.access)) return null;
  const x = Number(r.x), y = Number(r.y); if (st !== 'in' && !(Number.isFinite(x) && Number.isFinite(y))) return null;
  const it: any = {}; const p = r.props && typeof r.props === 'object' && !Array.isArray(r.props) ? r.props : {};
  for (const k of Object.keys(p)) if (!['uid', 'sid', 'id', 'qty', '__proto__', 'constructor', 'prototype'].includes(k)) it[k] = p[k];
  it.id = r.item_def; it.qty = r.qty; it.sid = r.id;
  const thing: HouseThing = { it, st, x: st === 'in' ? 0 : x, y: st === 'in' ? 0 : y };
  if (st === 'in') thing.box = r.container; if (st === 'secure') thing.acc = r.access;
  return { sid: r.id, house: r.house_id, thing };
}
const itemArgs = (w: HouseItemWrite) => { const r = w.row!; return [w.sid, w.house, w.realmId, r.def, r.qty, dbJson(r.props || {}), r.st === 'down' ? 'down' : 'secure', r.st === 'in' ? r.box : null, r.st === 'secure' ? r.acc : null, r.st === 'in' ? null : r.x, r.st === 'in' ? null : r.y]; };
/* MP-08h-03: a fresh lock for a house, from the operating system's randomness (a key id is never guessed from the world's dice) */
export function newHouseKeyId() { return LOCKS.newKeyId(() => crypto.randomInt(36) / 36); }
/* what a house's row keeps of its lists and lock */
const listsRow = (h: House) => dbJson(h.lists);
const flagsRow = (h: House) => JSON.stringify({ keyId: h.flags.keyId, open: h.flags.open, ...(h.flags.look ? { look: h.flags.look } : {}) });
/* MP-08h-05: the upkeep clocks and purse as the row keeps them (shared/housing.js fresh / pass; debt: the weeks paid from an absent
   owner's bank, taken from it when the owner next comes into the world) */
const upkeepRow = (h: House) => JSON.stringify(h.up);
/* MP-08h-03: a list entry as the sign shows it to the owner and co-owners: an opaque reference (never the character's id) and the name */
export function listRef(houseId: string, characterId: string) { return crypto.createHash('sha256').update(houseId + ':' + characterId).digest('hex').slice(0, 16); }
export class PgHouseStore implements HouseStore {
  constructor(private db: Db) {}
  async load(realmId: string) {
    const r = await this.db.query(`select h.id, h.realm_id, h.account_id, h.owner_id, h.plan, h.x, h.y, h.side, h.name, h.lists, h.upkeep, h.flags, h.rev, h.created_at, c.name as owner_name
      from game.houses h join game.characters c on c.id = h.owner_id where h.realm_id = $1 order by h.created_at, h.id limit ${HOUSING.loadLimit}`, [realmId]);
    return r.rows;
  }
  async insertIn(c: Tx, h: House) {
    const r = await c.query(`insert into game.houses (id, realm_id, account_id, owner_id, plan, x, y, side, name, lists, upkeep, flags, rev)
      select $1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12::jsonb, $13
      where exists (select 1 from game.characters where id = $4 and account_id = $3 and realm_id = $2 and deleted_at is null)
      on conflict do nothing returning id`,
      [h.id, h.realmId, h.account, h.owner, h.plan, h.x, h.y, h.side, h.name, listsRow(h), JSON.stringify(h.up), flagsRow(h), h.rev]);
    if (r.rowCount) return;
    /* nothing inserted: the same house already written (a retry after a commit whose answer was lost) is fine; anything else is
       the account's other house (or the owner is gone), and the whole transaction is rolled back */
    const had = await c.query('select 1 from game.houses where id = $1 and account_id = $2 and owner_id = $3', [h.id, h.account, h.owner]);
    if (!had.rowCount) throw new HouseTaken(h.id, h.owner);
  }
  async elsewhere(accountId: string, realmId: string) {
    const r = await this.db.query('select count(*)::int as n from game.houses where account_id = $1 and realm_id <> $2', [accountId, realmId]);
    return r.rows[0].n as number;
  }
  async loadItems(realmId: string) {
    const r = await this.db.query(`select hi.id, hi.house_id, hi.item_def, hi.qty, hi.props, hi.state, hi.container, hi.access, hi.x, hi.y
      from game.house_items hi join game.houses h on h.id = hi.house_id
      where h.realm_id = $1 and not exists (select 1 from game.items i where i.id = hi.id) order by hi.house_id, hi.updated_at, hi.id limit ${HOUSING.itemLoadLimit}`, [realmId]);
    return r.rows;
  }
  async itemsIn(c: Tx, list: HouseItemWrite[]) {
    for (const w of list) {
      if (!w.row) { await c.query('delete from game.house_items where id = $1 and house_id = $2', [w.sid, w.house]); continue; }
      const r = await c.query(`insert into game.house_items (id, house_id, item_def, qty, props, state, container, access, x, y)
        select $1, $2, $4, $5, $6::jsonb, $7, $8, $9, $10, $11 where exists (select 1 from game.houses where id = $2 and realm_id = $3)
        on conflict (id) do update set house_id = excluded.house_id, item_def = excluded.item_def, qty = excluded.qty, props = excluded.props, state = excluded.state,
          container = excluded.container, access = excluded.access, x = excluded.x, y = excluded.y, updated_at = now()
        returning id`, itemArgs(w));
      if (!r.rowCount) throw new Error(`house ${w.house} is not in this realm's table: the item ${w.sid} is not stored`);
    }
  }
  async updateIn(c: Tx, h: House) {
    try {
      const r = await c.query(`update game.houses set name = $3, lists = $4::jsonb, flags = $5::jsonb, upkeep = $7::jsonb, rev = $6, owner_id = $8, account_id = $9, updated_at = now() where id = $1 and realm_id = $2 and rev < $6`,
        [h.id, h.realmId, h.name, listsRow(h), flagsRow(h), h.rev, upkeepRow(h), h.owner, h.account]);   // MP-08h-05: the upkeep with the rest; MP-08h-06: the owner (a transfer)
      /* MP-08h-06 (review M1): a change of owner must land, or nothing of the write may (the gold and keys that went with it) */
      if (h.xfer && !r.rowCount) throw new Error('a house changing hands was not written (no row at an older revision): the write is refused');
    } catch (e) {   // MP-08h-06: a transfer to an account that owns a house elsewhere (houses_one_per_account): refused like a second placing
      if ((e as any)?.code === '23505' && String((e as any)?.constraint || '').includes('one_per_account')) throw new HouseTaken(h.id, h.owner);
      throw e;
    }
  }
  async realmTx(fence: Fence, journal: Entry[], fn: (c: Tx) => Promise<void>) {
    await writeTx(this.db, async c => { await assertOwner(c, fence); await fn(c); await insertEntries(c, journal); });
  }
  async fallIn(c: Tx, houseId: string, realmId: string) {
    await c.query('delete from game.houses where id = $1 and realm_id = $2', [houseId, realmId]);   // game.house_items: on delete cascade
  }
  async demolishIn(c: Tx, houseId: string, realmId: string, ownerId: string) {
    await c.query('delete from game.houses where id = $1 and realm_id = $2 and owner_id = $3', [houseId, realmId, ownerId]);
  }
  async bankGold(characterIds: string[]) {
    const out = new Map<string, number>(); if (!characterIds.length) return out;
    const r = await this.db.query(`select c.id::text as id, coalesce(sum(i.qty) filter (where i.container = 'bank' and i.item_def = 'gold'), 0)::bigint as g
      from game.characters c left join game.items i on i.character_id = c.id where c.id = any($1::uuid[]) group by c.id`, [characterIds]);
    for (const row of r.rows) out.set(row.id, Number(row.g));
    return out;
  }
}
/* the same contract in memory, for unit tests */
export class MemoryHouseStore implements HouseStore {
  rows: any[] = []; fail = false;
  async load(realmId: string) { return this.rows.filter(r => r.realm_id === realmId).map(r => Object.assign({}, r)); }
  async insertIn(_c: Tx, h: House) {
    if (this.fail) throw new Error('the database is not reachable');
    if (this.rows.some(r => r.id === h.id)) return;
    if (this.rows.some(r => r.account_id === h.account)) throw new HouseTaken(h.id, h.owner);
    this.rows.push({ id: h.id, realm_id: h.realmId, account_id: h.account, owner_id: h.owner, plan: h.plan, x: h.x, y: h.y, side: h.side, name: h.name, lists: JSON.parse(listsRow(h)), upkeep: JSON.parse(JSON.stringify(h.up)), flags: JSON.parse(flagsRow(h)), rev: h.rev, created_at: new Date().toISOString(), owner_name: h.ownerName });
  }
  async updateIn(_c: Tx, h: House) {
    if (this.fail) throw new Error('the database is not reachable');
    const r = this.rows.find(x => x.id === h.id && x.realm_id === h.realmId); if (!r || r.rev >= h.rev) { if (h.xfer) throw new Error('a house changing hands was not written'); return; }   // review M1
    if (r.account_id !== h.account && this.rows.some(x => x !== r && x.account_id === h.account)) throw new HouseTaken(h.id, h.owner);   // MP-08h-06: the unique index
    Object.assign(r, { owner_id: h.owner, account_id: h.account, owner_name: h.ownerName, name: h.name, lists: JSON.parse(listsRow(h)), flags: JSON.parse(flagsRow(h)), upkeep: JSON.parse(upkeepRow(h)), rev: h.rev });
  }
  journal: Entry[] = []; banks = new Map<string, number>(); fellIds: string[] = [];   // MP-08h-05
  async realmTx(_fence: Fence, journal: Entry[], fn: (c: Tx) => Promise<void>) {
    if (this.fail) throw new Error('the database is not reachable');
    const rows = this.rows.map(r => JSON.parse(JSON.stringify(r))), items = this.items.slice();
    try { await fn(null as unknown as Tx); } catch (e) { this.rows = rows; this.items = items; throw e; }   // all or nothing
    this.journal.push(...journal);
  }
  async fallIn(_c: Tx, houseId: string, realmId: string) {
    const n = this.rows.length; this.rows = this.rows.filter(r => !(r.id === houseId && r.realm_id === realmId));
    if (this.rows.length !== n) { this.items = this.items.filter(r => r.house_id !== houseId); this.fellIds.push(houseId); }
  }
  async demolishIn(_c: Tx, houseId: string, realmId: string, ownerId: string) {
    if (this.fail) throw new Error('the database is not reachable');
    this.rows = this.rows.filter(r => !(r.id === houseId && r.realm_id === realmId && r.owner_id === ownerId)); this.items = this.items.filter(r => this.rows.some(x => x.id === r.house_id));
  }
  async bankGold(characterIds: string[]) { const out = new Map<string, number>(); for (const id of characterIds) out.set(id, this.banks.get(id) ?? 0); return out; }
  async elsewhere(accountId: string, realmId: string) { return this.rows.filter(r => r.account_id === accountId && r.realm_id !== realmId).length; }
  items: any[] = []; held = new Set<string>();   // MP-08h-04: game.house_items, and the item ids characters hold (game.items)
  async loadItems(realmId: string) { const hs = new Set(this.rows.filter(r => r.realm_id === realmId).map(r => r.id)); return this.items.filter(r => hs.has(r.house_id) && !this.held.has(r.id)).map(r => JSON.parse(JSON.stringify(r))); }
  async itemsIn(_c: Tx, list: HouseItemWrite[]) {
    if (this.fail) throw new Error('the database is not reachable');
    const next = this.items.map(r => r);   // all or nothing, as one transaction
    for (const w of list) {
      const i = next.findIndex(r => r.id === w.sid);
      if (!w.row) { if (i >= 0 && next[i].house_id === w.house) next.splice(i, 1); continue; }
      if (!this.rows.some(r => r.id === w.house && r.realm_id === w.realmId)) throw new Error(`house ${w.house} is not in this realm's table: the item ${w.sid} is not stored`);
      const a = itemArgs(w), row = { id: a[0], house_id: a[1], item_def: a[3], qty: a[4], props: JSON.parse(a[5] as string), state: a[6], container: a[7], access: a[8], x: a[9], y: a[10] };
      if (i >= 0) next[i] = row; else next.push(row);
    }
    this.items = next;
  }
}
