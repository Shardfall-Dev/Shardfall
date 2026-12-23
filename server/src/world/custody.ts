/* Living Wilderness — one item from a body to an NPC and back, as itself (docs/server/NPC_CUSTODY.md).
   Today an adventurer or outlaw who takes from a body keeps a copy without the item's id (adventurers.ts stow) and its own body
   gets a new item made from the kind and the wear (world.ts folkDied): the original dagger, its maker and its salvage are gone.
   This is the database half of the repair, OFF BY DEFAULT (NPC_CUSTODY); npchold.ts is the world's half:
     · take: one item leaves a body in the realm's 'ground' row and is held by the NPC;
     · drop: everything the NPC holds is laid on its own body (its death);
   each in one transaction, under the realm's epoch, with its receipt in the economy journal.
   Who holds an item: a character's items are game.items, the ground's are the 'ground' row, an NPC's are the row 'npc_custody'
   (its own row: an 'adventurers' snapshot can neither drop nor overwrite what is held here, and a server that does not know the
   key leaves it as it is). The record moves whole, exactly as it was stored: id, kind, quantity and every property.
   Lock order: the realm's owner row, 'ground', 'npc_custody'. A character's write that takes from the ground writes 'ground' in
   its own transaction, so it and a take wait for each other; it calls assertFree there, which is what refuses the loser. */
import crypto = require('node:crypto');
import type { Db, Tx } from '../db/pool';
import { writeTx } from '../db/pool';
import { dbJson } from '../db/json';
import GH = require('../../../shared/greenhand');
import adapter = require('../../../shared/game-rules-adapter');
import { assertOwner, type Fence } from './store';
import { UUID, type GroundItem, type GroundRow, type GroundSave } from './ground';
import { ITEMS } from './items';
import { insertEntries } from './ledger';

export const CUSTODY = { key: 'npc_custody', version: 1, perNpc: 30 };   // perNpc: as ADVENT.packMax
export interface CustodySave { v: 1; holds: Record<string, GroundItem[]> }

/* op: the operation's id (a UUID), the same on every retry. seen: revisionOf(the body) when the NPC decided; null when the body
   was written in this same transaction, so there is no older sight of it to compare */
export interface TakeIntent { op: string; npc: string; body: string; sid: string; seen: string | null }
export interface DropIntent { op: string; npc: string; body: GroundRow }   // body: the NPC's own, its other goods already in it
/* asked inside the transaction, with the body and the item as the database holds them */
export type Permit = (body: GroundRow, item: GroundItem) => Right;
export type Move = { k: 'take'; permit: Permit } & TakeIntent | { k: 'drop' } & DropIntent;
export type Right = { ok: true; crime: boolean } | { ok: false; why: string };
export type Receipt = { ok: true; replayed: boolean; op: string; items: GroundItem[]; crime: boolean } | { ok: false; why: string };

const NPC = /^[a-z0-9][a-z0-9_:-]{0,63}$/i;
const holder = (npc: string) => 'npc:' + npc;
/* jsonb keeps no key order, so a digest is taken over sorted keys */
function sorted(v: any): any {
  if (Array.isArray(v)) return v.map(sorted);
  if (v && typeof v === 'object') { const o: any = {}; for (const k of Object.keys(v).sort()) o[k] = sorted(v[k]); return o; }
  return v;
}
const digest = (v: unknown) => crypto.createHash('sha256').update(JSON.stringify(sorted(v))).digest('hex');
/* what a body is at one moment: whose it is, where it lies and all it holds. Anything taken or added makes it another */
export const revisionOf = (b: GroundRow) => digest([b.id, b.k, b.o ?? null, b.x, b.y, b.s, b.it]);

/* may this NPC take from this body now? The rules a character's take goes by (world.ts bodyRefusal, lawLooted), for an NPC:
   it must have got there; a Greenhand's belongings and kills are never taken; an innocent's body inside its loot rights is a
   crime, which only an outlaw commits and never under a guard's eyes. The crime is the caller's to record, and only once the
   take has committed (a receipt that is not a replay). */
export interface RightsAt {
  now: number; npc: { id: string; outlaw: boolean; x: number; y: number }; reach: number; guarded: boolean;
  diedAt: number; noto?: 'innocent' | 'criminal' | 'murderer'; ownerGreenhand?: boolean;
  killer?: string | null; killerGreenhand?: boolean;
}
export function npcRights(SF: any, body: Pick<GroundRow, 'id' | 'k' | 'o' | 'x' | 'y'>, a: RightsAt): Right {
  const no = (why: string): Right => ({ ok: false, why });
  if (!(Math.hypot(body.x - a.npc.x, body.y - a.npc.y) <= a.reach)) return no('out of reach');
  if (body.k === 'c') { const w = GH.lootRefusal({ looter: a.npc.id, looterGh: false, killer: a.killer ?? null, killerGh: !!a.killerGreenhand, ago: a.now - a.diedAt }); return w ? no(w) : { ok: true, crime: false }; }
  if (body.o === a.npc.id) return { ok: true, crime: false };
  if (a.ownerGreenhand) return no('a Greenhand\'s belongings are kept');
  if ((a.noto ?? 'innocent') !== 'innocent' || SF.lootStatus({ diedAt: a.diedAt, owner: body.o }, a.npc.id, a.now).lawful) return { ok: true, crime: false };
  if (!a.npc.outlaw) return no('inside the owner\'s loot rights');
  if (a.guarded) return no('under a guard\'s eyes');
  return { ok: true, crime: true };
}

export class NpcCustody {
  readonly enabled: boolean;
  constructor(private db: Db, opts: { enabled?: boolean } = {}) { this.enabled = opts.enabled === true; }

  take(f: Fence, i: TakeIntent, permit: Permit): Promise<Receipt> { return this.move(f, [{ k: 'take', permit, ...i }]).then(r => r[0]); }
  /* the NPC died: all it holds onto its body, which is in the ground row already or is put there (the receipt's items: one
     that is held twice is not among them and stays held). Works when takes are off, so
     turning the feature off never leaves an item where no player can reach it */
  drop(f: Fence, i: DropIntent): Promise<Receipt> { return this.move(f, [{ k: 'drop', ...i }]).then(r => r[0]); }

  /* several moves in order, in one transaction: a refused one changes nothing and the others stand. before: what must be written
     first in it (the server's own ground, so the bodies are in the row as the world has them now) */
  async move(f: Fence, moves: readonly Move[], before?: (c: Tx) => Promise<unknown>): Promise<Receipt[]> {
    const early = moves.map(m => this.refusal(m)); if (!before && early.every(Boolean)) return early as Receipt[];
    return writeTx(this.db, async c => {
      if (before) await before(c);
      const s = await lock(c, f), out: Receipt[] = []; let wrote = false;
      for (let n = 0; n < moves.length; n++) {
        const m = moves[n], a = early[n] || (m.k === 'take' ? await takeIn(c, f, s, m) : await dropIn(c, f, s, m));
        out.push(a); if (a.ok && !a.replayed) wrote = true;
      }
      if (wrote) { await put(c, f, GROUND_ROW, 1, s.ground); await put(c, f, CUSTODY.key, CUSTODY.version, s.held); }
      return out;
    });
  }
  private refusal(m: Move): Receipt | null {
    if (m.k === 'take') return !this.enabled ? { ok: false, why: 'disabled' } : !UUID.test(m.op) || !NPC.test(m.npc) || !UUID.test(m.sid) ? { ok: false, why: 'bad intent' } : null;
    const b = m.body; return !UUID.test(m.op) || !NPC.test(m.npc) || !b || b.k !== 'b' || b.o !== m.npc || !Array.isArray(b.it) ? { ok: false, why: 'bad intent' } : null;
  }
  /* a move() whose answer was lost: did it commit? null: no. It waits for that transaction if the database still has it open.
     A move that has no receipt while another of its transaction has one was refused */
  async outcome(f: Fence, moves: readonly Move[]): Promise<Receipt[] | null> {
    return writeTx(this.db, async c => {
      await lock(c, f); const got: Receipt[] = [];
      for (const m of moves) got.push(await receipt(c, m.op, intentOf(f, m)) || { ok: false, why: 'refused' });
      return got.some(r => r.ok) ? got : null;
    });
  }

  /* what each NPC of the realm holds */
  async held(realmId: string): Promise<CustodySave> {
    const r = await this.db.query('select version, data from game.world_state where realm_id = $1 and key = $2', [realmId, CUSTODY.key]);
    return readHeld(r.rows[0]);
  }

  /* a check for boot, before anyone joins. A ground row captured before a take and written after it can show the item on the body
     again: the committed take is the later truth, so the ground's copy goes. An item a character also holds is reported and left
     alone on both sides: no committed order explains it, so a person decides. */
  async audit(f: Fence): Promise<{ ground: string[]; character: string[] }> {
    return writeTx(this.db, async c => {
      const { ground, held } = await lock(c, f), all = new Set(Object.values(held.holds).flat().map(g => g[0]));
      const twice: string[] = [];
      for (const r of ground.rows) r.it = r.it.filter(g => !all.has(g[0]) || (twice.push(g[0]), false));
      if (twice.length) await put(c, f, GROUND_ROW, 1, ground);
      const character = (await c.query('select id::text as id from game.items where id = any($1::uuid[])', [[...all]])).rows.map(r => r.id as string);
      return { ground: twice, character };
    });
  }
}

interface Rows { ground: GroundSave; held: CustodySave }
const intentOf = (f: Fence, m: Move) => digest(m.k === 'take' ? ['npc_take', f.realmId, m.npc, m.body, m.sid, m.seen] : ['npc_drop', f.realmId, m.npc, m.body.id]);
async function takeIn(c: Tx, f: Fence, { ground, held }: Rows, i: TakeIntent & { k: 'take'; permit: Permit }): Promise<Receipt> {
  const intent = intentOf(f, i), had = await receipt(c, i.op, intent); if (had) return had;
  const body = ground.rows.find(r => r.id === i.body);
  if (!body) return { ok: false, why: 'the body is gone' };
  if (body.k !== 'b' && body.k !== 'c') return { ok: false, why: 'not a body' };
  const n = body.it.findIndex(g => g[0] === i.sid); if (n < 0) return { ok: false, why: 'the item is gone' };
  if (i.seen !== null && revisionOf(body) !== i.seen) return { ok: false, why: 'the body has changed' };
  const item = body.it[n], bad = badItem(item); if (bad) return { ok: false, why: bad };
  /* already somewhere else as well: which one is the property is not for a take to decide */
  if (count(ground, i.sid) > 1 || holderOf(held, i.sid) || (await withCharacter(c, [i.sid])).size) return { ok: false, why: 'the item is held twice' };
  const mine = held.holds[i.npc] || []; if (mine.length >= CUSTODY.perNpc) return { ok: false, why: 'it can carry no more' };
  const right = i.permit(body, item); if (!right.ok) return right;
  body.it.splice(n, 1); held.holds[i.npc] = mine.concat([item]);
  return journal(c, f, 'npc_take', i.op, intent, [item], body.id, holder(i.npc), right.crime, { npc: i.npc, remains: body.id });
}
async function dropIn(c: Tx, f: Fence, { ground, held }: Rows, i: DropIntent & { k: 'drop' }): Promise<Receipt> {
  const b = i.body, intent = intentOf(f, i), had = await receipt(c, i.op, intent); if (had) return had;
  const all = held.holds[i.npc] || []; if (!all.length) return { ok: false, why: 'it holds nothing' };
  /* one that is somewhere else as well stays in its hands, for a person to decide; the others are not held back by it */
  const owned = await withCharacter(c, all.map(g => g[0])), aside = all.filter(g => count(ground, g[0]) || b.it.some(o => o[0] === g[0]) || owned.has(g[0]));
  const items = all.filter(g => !aside.includes(g)), sids = items.map(g => g[0]); if (!items.length) return { ok: false, why: 'the item is held twice' };
  let body = ground.rows.find(r => r.id === b.id);
  if (body && (body.k !== 'b' || body.o !== i.npc)) return { ok: false, why: 'not its body' };
  if (!body) ground.rows.push(body = { ...b, it: b.it.slice() });
  body.it.push(...items); body.kp = (body.kp || []).concat(sids); if (aside.length) held.holds[i.npc] = aside; else delete held.holds[i.npc];
  return journal(c, f, 'npc_drop', i.op, intent, items, holder(i.npc), b.id, false, { npc: i.npc, remains: b.id });
}

/* for a character's item write that brings items from the ground, inside its transaction: throws, and so rolls the whole write
   back, when an NPC already holds one of them. The ground row is locked first, as a take locks it, so a take is over or not begun */
export async function assertFree(c: Tx, f: Fence, sids: string[]): Promise<void> {
  if (!sids.length) return; await assertOwner(c, f);
  await c.query('select 1 from game.world_state where realm_id = $1 and key = $2 for update', [f.realmId, GROUND_ROW]);
  const held = readHeld((await c.query('select version, data from game.world_state where realm_id = $1 and key = $2', [f.realmId, CUSTODY.key])).rows[0]), s = sids.find(x => holderOf(held, x));
  if (s) throw new Error(`item ${s} is held by an NPC`);
}

const GROUND_ROW = 'ground';
/* both rows, locked in one order. A realm without them gets them first, so that two first takes meet on the same row */
async function lock(c: Tx, f: Fence): Promise<Rows> {
  await assertOwner(c, f);
  const row = async (key: string) => (await c.query('select version, data from game.world_state where realm_id = $1 and key = $2 for update', [f.realmId, key])).rows[0];
  let g = await row(GROUND_ROW);
  if (!g) { await create(c, f, GROUND_ROW, 1, { v: 1, rows: [] }); g = await row(GROUND_ROW); }
  if (g.version !== 1 || !g.data || g.data.v !== 1 || !Array.isArray(g.data.rows)) throw new Error('ground row: not a list of remains');
  let h = await row(CUSTODY.key);
  if (!h) { await create(c, f, CUSTODY.key, CUSTODY.version, { v: 1, holds: {} }); h = await row(CUSTODY.key); }
  return { ground: g.data, held: readHeld(h) };
}
/* a row this code cannot read is never written over: the items in it are someone's */
function readHeld(row: { version: number; data: any } | undefined): CustodySave {
  if (!row) return { v: 1, holds: {} };
  const h = row.data && row.data.holds;
  if (row.version !== CUSTODY.version || row.data.v !== 1 || !h || typeof h !== 'object' || Array.isArray(h) || !Object.values(h).every(l => Array.isArray(l) && l.every(g => Array.isArray(g) && typeof g[0] === 'string'))) throw new Error('npc_custody row: not readable');
  return row.data;
}
const create = (c: Tx, f: Fence, key: string, version: number, data: unknown) =>
  c.query('insert into game.world_state (realm_id, key, version, data) values ($1, $2, $3, $4::jsonb) on conflict (realm_id, key) do nothing', [f.realmId, key, version, dbJson(data)]);
const put = (c: Tx, f: Fence, key: string, version: number, data: unknown) =>
  c.query('update game.world_state set version = $3, data = $4::jsonb, saved_at = now() where realm_id = $1 and key = $2', [f.realmId, key, version, dbJson(data)]);

const count = (g: GroundSave, sid: string) => g.rows.reduce((n, r) => n + r.it.filter(x => x[0] === sid).length, 0);
const holderOf = (h: CustodySave, sid: string) => Object.keys(h.holds).find(n => h.holds[n].some(g => g[0] === sid));
/* which of these a character has */
async function withCharacter(c: Tx, sids: string[]) { return new Set((await c.query('select id::text as id from game.items where id = any($1::uuid[])', [sids])).rows.map(r => r.id as string)); }
/* gold has its own books (the purse, the supply): it is not a single thing with an id to keep */
function badItem(g: GroundItem): string | null {
  if (g[1] === 'gold') return 'gold is not held in custody';
  if (!UUID.test(g[0]) || !(g[2] <= ITEMS.maxStack)) return 'bad item';
  return adapter.load().checkStoredItem({ item_def: g[1], qty: g[2], container: 'pack', slot: null, props: g[3] });
}

/* the receipt is the journal's own row, its id the operation's: written with the move or not at all, and never changed */
async function receipt(c: Tx, op: string, intent: string): Promise<Receipt | null> {
  const r = (await c.query('select detail from game.econ_journal where tx_id = $1', [op])).rows[0]; if (!r) return null;
  if (r.detail.intent !== intent) return { ok: false, why: 'the operation id was used for something else' };
  return { ok: true, replayed: true, op, items: r.detail.moved, crime: r.detail.crime };
}
/* a move between holders: no gold, no source, no sink */
async function journal(c: Tx, f: Fence, op: string, id: string, intent: string, items: GroundItem[], from: string, to: string, crime: boolean, detail: Record<string, unknown>): Promise<Receipt> {
  await insertEntries(c, [{ tx: id, realm: f.realmId, at: Date.now(), op, actor: null, req: null, category: null, gold: 0, moves: {},
    items: items.map(g => ({ sid: g[0], def: g[1], qty: g[2], from, to })), detail: { ...detail, intent, crime, moved: items } }]);
  return { ok: true, replayed: false, op: id, items, crime };
}
