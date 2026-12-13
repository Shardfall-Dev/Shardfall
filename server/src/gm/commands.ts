/* MP-09-02 — typed, audited Game Master commands and compensating transactions. docs/server/GAME_MASTER.md "Compensations".
   A compensation corrects what a character holds after a fault (an item lost to a crash, a duplicate to take back, a refund):
   it never edits or removes history. It is a new economic transaction with its own journal row (op gm.grant or gm.revoke,
   category gm_grant: a source, gm_revoke: a sink), written in the SAME database transaction as the character's items, and
   that row names the GM account, its role, the reason and, if given, the journal transaction it corrects (compensates).
   Every command is typed (a closed JSON schema per op: unknown keys, wrong types, fractions and oversized numbers are refused
   before anything runs), carries a request id (a UUID: the same command sent twice is applied once; the journal row keeps it
   as `gm:<uuid>`), and is written to game.audit_events twice: when it is asked for and with its outcome.
   This module is pure (no I/O): the rules on a rules-shaped character; the gateway decides where it runs (in the world for a
   character in play, in the save queue for one that is not) and the routes do the auditing. */
import crypto = require('node:crypto');
import type { ItemMove } from '../world/ledger';

export const GM_LIMITS = {
  goldMax: 1_000_000,   // gold in one grant
  stackMax: 10_000,     // units of anything else that stacks
  unitsMax: 20,         // separate pieces of something that does not stack (each its own item)
  reasonMin: 8, reasonMax: 500,
};
const uuid = { type: 'string', pattern: '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' } as const;   // plain UUIDs only (no urn: prefix); the route lowercases them
const common = {
  characterId: uuid, requestId: uuid,
  reason: { type: 'string', minLength: GM_LIMITS.reasonMin, maxLength: GM_LIMITS.reasonMax },
  compensates: uuid,   // the economy journal transaction (tx_id) this corrects, when there is one
} as const;
export const GRANT_SCHEMA = { type: 'object', additionalProperties: false, required: ['characterId', 'requestId', 'reason', 'itemDef', 'qty'],
  properties: { ...common, itemDef: { type: 'string', pattern: '^[a-z][a-z0-9_]{0,63}$' }, qty: { type: 'integer', minimum: 1, maximum: GM_LIMITS.goldMax }, container: { type: 'string', enum: ['pack', 'bank'] },
    event: { type: 'string', pattern: '^ev[0-9a-f]{8}$' } } } as const;   // SBX-8: a one-off reward of a live event (gm/events.ts): its row names the event
export const REVOKE_SCHEMA = { type: 'object', additionalProperties: false, required: ['characterId', 'requestId', 'reason', 'itemId'],
  properties: { ...common, itemId: uuid, qty: { type: 'integer', minimum: 1, maximum: GM_LIMITS.goldMax } } } as const;

export interface GrantCmd { op: 'grant'; characterId: string; requestId: string; reason: string; compensates?: string; itemDef: string; qty: number; container?: 'pack' | 'bank'; event?: string }
export interface RevokeCmd { op: 'revoke'; characterId: string; requestId: string; reason: string; compensates?: string; itemId: string; qty?: number }
export type GmCmd = GrantCmd | RevokeCmd;
export interface Applied { items: ItemMove[]; gold: number; look: boolean }
export type Outcome = { ok: true; applied: Applied } | { ok: false; why: string };

/* the command with every id in lower case (the journal's holder keys and the request ids compare as text) */
export function normalise<T extends GmCmd>(cmd: T): T {
  const o: any = Object.assign({}, cmd);
  for (const k of ['characterId', 'requestId', 'itemId', 'compensates']) if (typeof o[k] === 'string') o[k] = o[k].toLowerCase();
  return o;
}
/* what the command does (not its reason): a request id used again for anything else is refused */
export function fingerprint(cmd: GmCmd): string {
  const c: any = cmd, keys = ['op', 'characterId', 'itemDef', 'qty', 'container', 'itemId', 'compensates'];
  if (c.event) keys.push('event');   // SBX-8 (only when given: the ids of older commands keep their fingerprint)
  return crypto.createHash('sha256').update(JSON.stringify(keys.map(k => c[k] ?? null))).digest('hex').slice(0, 32);
}
/* the reason as it is kept: control characters out, spaces collapsed */
export const cleanReason = (s: string) => s.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim();
/* the journal's retry key for a GM command (printable, 39 characters: inside the column's 16-64) */
export const gmKey = (requestId: string) => 'gm:' + requestId.toLowerCase();

/* grant: new items from nothing, into the backpack (within what the character can carry) or the bank */
export function applyGrant(SF: any, ch: any, characterId: string, cmd: GrantCmd): Outcome {
  const d = Object.prototype.hasOwnProperty.call(SF.ITEMS, cmd.itemDef) ? SF.ITEMS[cmd.itemDef] : null;
  if (!d) return { ok: false, why: 'No item is called that.' };
  const q = cmd.qty, gold = cmd.itemDef === 'gold';
  if (!Number.isSafeInteger(q) || q < 1) return { ok: false, why: 'The quantity must be a whole number of 1 or more.' };
  if (gold ? q > GM_LIMITS.goldMax : d.stack ? q > GM_LIMITS.stackMax : q > GM_LIMITS.unitsMax)
    return { ok: false, why: `At most ${gold ? GM_LIMITS.goldMax : d.stack ? GM_LIMITS.stackMax : GM_LIMITS.unitsMax} in one grant.` };
  const made: any[] = [];
  if (d.stack) made.push(SF.newItem(cmd.itemDef, q));
  else for (let i = 0; i < q; i++) made.push(SF.EQ.isGear(cmd.itemDef) || SF.WEARABLE(cmd.itemDef) ? SF.EQ.make(cmd.itemDef, { origin: 'gm' }) : SF.newItem(cmd.itemDef, 1));
  for (const it of made) if (!SF.itemShapeOk(it)) return { ok: false, why: 'That item cannot be made.' };
  const into = cmd.container === 'bank' ? ch.bank : ch.pack;
  if (d.stack) { const ex = into.items.find((o: any) => SF.canStack(o, made[0])); if (ex && ex.qty + q > 1_000_000_000) return { ok: false, why: 'That stack would be too large.' }; }
  if (into === ch.pack) {   // checked before anything moves: a grant is whole or refused
    const cap = SF.EQ.capFor(ch), kg = made.reduce((s, it) => s + SF.itemKg(it), 0);
    if (SF.containerKg(ch.pack) + kg > cap.kg + 1e-9) return { ok: false, why: 'Too heavy for that backpack: grant it to the bank.' };
  }
  for (const it of made) SF.addItem(into, it);
  return { ok: true, applied: { items: [{ def: cmd.itemDef, qty: q, to: characterId }], gold: gold ? q : 0, look: false } };
}

/* revoke: an item (or part of a stack) the character holds anywhere — backpack, bank or worn — leaves the world */
export function applyRevoke(SF: any, ch: any, characterId: string, cmd: RevokeCmd): Outcome {
  const id = cmd.itemId.toLowerCase();
  let where: any[] | null = null, slot: string | null = null, it: any = null;
  for (const c of [ch.pack, ch.bank]) { const f = c.items.find((x: any) => typeof x.sid === 'string' && x.sid.toLowerCase() === id); if (f) { where = c.items; it = f; break; } }
  if (!it) for (const s of Object.keys(ch.equip || {})) { const x = ch.equip[s]; if (x && typeof x.sid === 'string' && x.sid.toLowerCase() === id) { slot = s; it = x; break; } }
  if (!it) return { ok: false, why: 'That character does not hold that item.' };
  if (Array.isArray(it.items) && it.items.length) return { ok: false, why: 'That container holds items: take those first.' };
  const q = cmd.qty ?? it.qty;
  if (!Number.isSafeInteger(q) || q < 1 || q > it.qty) return { ok: false, why: `There are only ${it.qty} of that.` };
  if (q === it.qty) { if (where) where.splice(where.indexOf(it), 1); else ch.equip[slot!] = null; }
  else it.qty -= q;
  if (ch.pack) ch.pack.ver = (ch.pack.ver || 0) + 1;
  return { ok: true, applied: { items: [{ sid: it.sid, def: String(it.id), qty: q, from: characterId }], gold: it.id === 'gold' ? -q : 0, look: !!slot } };
}

export function applyCmd(SF: any, ch: any, characterId: string, cmd: GmCmd): Outcome {
  return cmd.op === 'grant' ? applyGrant(SF, ch, characterId, cmd) : applyRevoke(SF, ch, characterId, cmd);
}

/* the journal row's fields for an applied command (the gateway adds the realm, the actor and the transaction id) */
export function journalOf(cmd: GmCmd, a: Applied, gm: { accountId: string; role: string }) {
  return {
    op: 'gm.' + cmd.op, req: gmKey(cmd.requestId),
    category: a.gold > 0 ? 'gm_grant' as const : a.gold < 0 ? 'gm_revoke' as const : null,
    gold: a.gold, moves: { [cmd.characterId]: a.gold }, items: a.items,
    detail: Object.assign({ gm: gm.accountId, role: gm.role, reason: cleanReason(cmd.reason), cmd: fingerprint(cmd) }, cmd.compensates ? { compensates: cmd.compensates } : {}, cmd.op === 'grant' && cmd.event ? { event: cmd.event } : {}),
  };
}
