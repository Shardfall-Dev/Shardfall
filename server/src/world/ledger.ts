/* MP-02-04 — the economy journal (docs/server/ECONOMY_LEDGER.md, migration 20261204190000_econ_journal.sql).
   Every economic transaction gets a durable transaction id (tx_id, a UUID made when it happens) and one row in the
   append-only game.econ_journal, written in the SAME database transaction as the change it records, so a row exists exactly
   when its change was saved — never a row for a change a crash lost, never a saved change without its row:
     · a character's transactions (a purchase, a sale, a lesson, a drop, a take, a death, every item command) wait in that
       character's list until its next item write (Gateway.saveItems) takes them, at the instant it snapshots the character's
       items; they go into that write's transaction, and back to the front of the list if the write fails;
     · the ground's own transactions (a creature's loot, remains that decay) wait in the realm's list until the next write
       that carries the realm's ground row (a world save, or a character's write with the ground: Living.save / capture) takes
       them, at the instant it snapshots the ground.
   Money supply: gold is the change to the realm's supply (+ a source, − a sink, 0 a move between holders) and moves is what
   each holder gained or lost (a character id, or 'ground'), so the sum of gold over a realm is the gold that exists there
   and the sum of moves per holder is what that holder has (auditSupply checks both against the database).
   Sources: opening (the gold that existed before the journal), starter, loot, shop_sell (paid from the shop's purse: owner
   decision D-03, server/src/world/purses.ts), quest (an optional quest's purse, once per character, MP-05-10), escort (the fee of an escort journey, paid at the destination's bank, UOR-1d), begging (a townsperson's purse, MP-05-08d), reconcile (+). Sinks: shop_buy, training, guild_found (founding a guild, MP-08c), housing (a house deed or vendor contract from an architect, MP-08h-02, UOR-4a; the weekly upkeep and arrears, MP-08h-05: a house's upkeep purse is the holder 'house:<id>', a prepayment a move into it), vendor_wage (a hired vendor's daily wage, UOR-4a), decay, purge, quarantine (MP-02-05), plunder (raiders of Brigand's Rest carry goods off the ground: back as loot where one falls, MP-04-01c), scavenge (an adventurer loots its own kill: back as loot on its body, MP-04-04e), reconcile (−). UOR-6: ship_buy (a sink) and ship_sell (a source) at the shipwright.
   UOR-1a: a bank note written at a bank is note_write (a sink: its gold leaves the supply into the note) and cashed note_cash (a
   source of the same amount); auditSupply reports the notes written, cashed and held, so no note ever makes gold.
   SBX-7: an advert hired for a town crier at a bank is herald, a sink.
   Gold sinks (2026-12-12): a paid repair at a crafting keeper is repair, a sink.
   SBX-4: a contract's reward is held in escrow under the holder 'contracts' (the realm's 'contracts' row: a move, not a sink); the
   clerk's posting fee is contract_fee, a sink. Paying a reward out, a refund and a collection are moves back to a character.
   UOR-5a: a stable fee (a pet stabled, or the days past its paid week at its claim) is stable, a sink.
   MP-09-02: a Game Master's compensation is gm_grant (a source) or gm_revoke (a sink), its row naming the GM and the reason.
   SBX-8: a Game Master's live event is gm_event (a source): an event chest (op gm.chest, the GM, the reason and the event) and the loot
   of event creatures an admin raised with their loot (op loot, the event and the GM in its detail).
   Command identity: a value command's retry key (a request id of 16-64 characters) is kept on its row; after a restart the
   gateway reads a character's recent keys back (recentRequests) so a retry is answered, never applied twice.
   Pure apart from the database helpers at the bottom; no timers. */
import crypto = require('node:crypto');
import type { Db, Tx } from '../db/pool';
import { tx } from '../db/pool';
import { assertOwner, type Fence } from './store';
import { dbJson } from '../db/json';
import { packItems } from './ledgeritems';

export const GROUND = 'ground';
export const LEDGER = { requestMin: 16, requestMax: 64, maxItems: 200, recentMs: 10 * 60_000 };
export type Category = 'opening' | 'starter' | 'loot' | 'shop_sell' | 'quest' | 'reconcile' | 'shop_buy' | 'training' | 'decay' | 'purge' | 'quarantine' | 'gm_grant' | 'gm_revoke' | 'plunder' | 'begging' | 'scavenge' | 'note_write' | 'note_cash' | 'guild_found' | 'housing' | 'escort' | 'stable' | 'ship_buy' | 'ship_sell' | 'vendor_wage' | 'repair' | 'work_order' | 'contract_fee' | 'herald' | 'gm_event';   // herald: an advert hired for a town crier (SBX-7, herald.ts), a sink   // work_order: a finished crafting work order paid from a keeper's purse (SBX-3, a source like shop_sell)   // repair: a paid repair at a crafting keeper (gold sinks 2026-12-12, economy.ts repairAt)   // vendor_wage: a player vendor's daily wage out of the gold it holds (UOR-4a, vendors.ts)   // stable: stable fees and pack animals (UOR-5a/5b)   // ship_*: a ship deed bought from the shipwright (a sink) or sold back (a source), UOR-6   // guild_found: the gold paid to found a guild (MP-08c, guilds.ts)   // note_*: a bank note written (its gold leaves the supply) and cashed (it comes back), UOR-1a   // scavenge: an NPC adventurer takes its kill's gold off the ground (MP-04-04e, adventurers.ts); plunder: raiders carry goods off the ground (MP-04-01c, raids.ts); gm_*: a Game Master's compensation (MP-09-02, gm/commands.ts); quest: an optional quest's purse (MP-05-10)
export interface ItemMove { sid?: string; def: string; qty: number; from?: string; to?: string; into?: string }   // into: the stack the units are in now (QA v0.311: a bank merge or a part)
export interface Entry {
  tx: string; realm: string; at: number; op: string; actor: string | null; req: string | null;
  category: Category | null; gold: number; moves: Record<string, number>; items: ItemMove[]; detail: Record<string, unknown>;
}
export type NewEntry = Omit<Entry, 'tx' | 'at' | 'req' | 'category' | 'actor' | 'items' | 'detail' | 'moves' | 'gold'> &
  Partial<Pick<Entry, 'actor' | 'req' | 'category' | 'items' | 'detail' | 'moves' | 'gold'>>;

/* a retry key is kept only as printable ASCII (the protocol allows any 1-64 UTF-16 units: an astral or NUL character would
   fail the column's check or Postgres' encoding, and the character's write would fail on every retry) */
const REQ = /^[\x21-\x7e]{16,64}$/;
const reqKey = (r: unknown) => typeof r === 'string' && REQ.test(r) ? r : null;
/* moves without the zero entries; gold is the sum of moves unless a source or sink says otherwise */
const clean = (m: Record<string, number>) => { const o: Record<string, number> = {}; for (const k of Object.keys(m)) if (Number.isSafeInteger(m[k]) && m[k] !== 0) o[k] = m[k]; return o; };

export class Ledger {
  private chars = new Map<string, Entry[]>();
  private grounds = new Map<string, Entry[]>();
  /* the value command being applied right now (Gateway.runValue): its retry key goes on what it records */
  context: { req?: string } | null = null;
  /* PL-03-06: told every character row as it is recorded (gm/watch.ts journalGains: gold and item gains, trades, vendor deals) */
  observe: ((e: Entry) => void) | null = null;
  stats = { recorded: 0, written: 0, putBack: 0, failures: 0, opened: 0, reconciled: 0, undone: 0 };
  constructor(private now: () => number = Date.now) {}

  /* an entry with its transaction id, not kept anywhere (openRealm writes its own at once) */
  entry(e: NewEntry): Entry {
    const moves = clean(e.moves || {});
    const gold = e.gold ?? 0;
    return { tx: crypto.randomUUID(), at: this.now(), realm: e.realm, op: e.op, actor: e.actor ?? null, req: reqKey('req' in e ? e.req : this.context?.req),
      category: gold ? (e.category ?? null) : (e.category === 'opening' || e.category === 'reconcile' ? e.category : null), gold, moves,
      items: (e.items || []).slice(0, LEDGER.maxItems), detail: e.detail || {} };
  }
  /* a character's transaction: written with that character's next item write */
  character(characterId: string, e: NewEntry): Entry {
    const x = this.entry(Object.assign({ actor: characterId }, e)); this.stats.recorded++;
    if (this.observe) try { this.observe(x); } catch { /* the watch never stops a transaction */ }
    let l = this.chars.get(characterId); if (!l) this.chars.set(characterId, l = []); l.push(x); return x;
  }
  /* the ground's own transaction: written with the next write that carries the realm's ground row */
  ground(realmId: string, e: Omit<NewEntry, 'realm'>): Entry {
    const x = this.entry(Object.assign({}, e, { realm: realmId })); x.req = null; this.stats.recorded++;
    let l = this.grounds.get(realmId); if (!l) this.grounds.set(realmId, l = []); l.push(x); return x;
  }
  /* UOR-4a: rows that belong with another living-world row of the realm (key 'vendors': a vendor's wage), written with that row */
  sys(realmId: string, key: string, e: Omit<NewEntry, 'realm'>): Entry {
    const x = this.entry(Object.assign({}, e, { realm: realmId })); x.req = null; this.stats.recorded++;
    const k = realmId + '#' + key; let l = this.grounds.get(k); if (!l) this.grounds.set(k, l = []); l.push(x); return x;
  }
  takeSys(realmId: string, key: string): Entry[] { return this.takeGround(realmId + '#' + key); }
  putBackSys(realmId: string, key: string, list: Entry[]) { this.putBackGround(realmId + '#' + key, list); }
  /* MP-08h-06: rows of that key are still waiting for their write */
  hasSys(realmId: string, key: string) { return (this.grounds.get(realmId + '#' + key) || []).length > 0; }
  /* MP-08h-06: a character's row taken back before any write carried it (a transfer the database refused) */
  dropCharacter(characterId: string, tx: string) { const l = this.chars.get(characterId); if (!l) return false; const i = l.findIndex(e => e.tx === tx); if (i < 0) return false; l.splice(i, 1); this.stats.undone++; if (!l.length) this.chars.delete(characterId); return true; }
  /* taken by a write at the instant it snapshots; given back (in front, in order) if that write fails */
  takeCharacter(characterId: string): Entry[] { const l = this.chars.get(characterId); if (!l) return []; this.chars.delete(characterId); return l; }
  takeGround(realmId: string): Entry[] { const l = this.grounds.get(realmId); if (!l) return []; this.grounds.delete(realmId); return l; }
  putBackCharacter(characterId: string, list: Entry[]) { if (!list.length) return; this.stats.putBack += list.length; this.chars.set(characterId, list.concat(this.chars.get(characterId) || [])); }
  putBackGround(realmId: string, list: Entry[]) { if (!list.length) return; this.stats.putBack += list.length; this.grounds.set(realmId, list.concat(this.grounds.get(realmId) || [])); }
  written(n: number) { this.stats.written += n; }
  /* MP-01-04: a command that threw is put back (World.command); what it recorded meanwhile goes too. Writes take the lists only
     when they snapshot (after the command), so during a command they only grow: a mark is how long they were. */
  mark(characterId: string, realmId: string) { return { characterId, realmId, c: (this.chars.get(characterId) || []).length, g: (this.grounds.get(realmId) || []).length }; }
  rollback(m: ReturnType<Ledger['mark']>) {
    const cut = (map: Map<string, Entry[]>, k: string, n: number) => { const l = map.get(k); if (!l || l.length <= n) return; this.stats.undone += l.length - n; if (n) l.length = n; else map.delete(k); };
    cut(this.chars, m.characterId, m.c); cut(this.grounds, m.realmId, m.g);
  }
  /* a write that had to leave the journal behind (fenced, or no longer possible): what it held is dropped with it */
  forget(characterId: string) { this.chars.delete(characterId); }
  pending() { let c = 0, g = 0; for (const l of this.chars.values()) c += l.length; for (const l of this.grounds.values()) g += l.length; return { characters: c, ground: g }; }
  info() { return Object.assign({}, this.stats, { pending: this.pending() }); }
}

/* gold a character holds anywhere (backpack, bank; worn pieces are never gold) */
export function goldOf(SF: any, ch: any): number { return (ch && ch.pack ? SF.count(ch.pack, 'gold') : 0) + (ch && ch.bank ? SF.count(ch.bank, 'gold') : 0); }
export function goldIn(items: any[]): number { let g = 0; for (const it of items || []) if (it && it.id === 'gold' && Number.isSafeInteger(it.qty)) g += it.qty; return g; }
export const itemMoves = (items: any[], from?: string, to?: string): ItemMove[] =>
  (items || []).slice(0, LEDGER.maxItems).map(it => { const m: ItemMove = { def: String(it.id), qty: it.qty | 0 }; if (typeof it.sid === 'string') m.sid = it.sid; if (from) m.from = from; if (to) m.to = to; return m; });

/* ---------- database ---------- */
/* the rows, in the caller's transaction. A tx id already in the journal is skipped (a write retried after a commit whose
   answer was lost), so writing the same entries again is harmless. Items are stored short (ledgeritems.ts; read them from game.econ_log). */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/* a name as the op and category columns take it: lower case, digits, _ and . (trapGone → trap_gone), at most max characters */
export const journalName = (s: string, max: number) => s.replace(/[A-Z]/g, c => '_' + c.toLowerCase()).replace(/[^a-z0-9_.]/g, '_').replace(/^[^a-z]+/, '').slice(0, max) || 'other';
/* an entry as the table takes it: a row that describes a change never keeps the change itself from being saved */
const asRow = (e: Entry): Entry => ({ ...e, op: journalName(e.op, 40), category: e.category && journalName(e.category, 32).replace(/\./g, '_') as Category,
  ...(e.actor && !UUID.test(e.actor) ? { actor: null, detail: { ...e.detail, actor: e.actor } } : {}) });
export async function insertEntries(c: Tx | { query(q: string, v: unknown[]): Promise<unknown> }, list: Entry[]): Promise<void> {
  if (!list.length) return;
  list = list.map(asRow);
  await c.query(`insert into game.econ_journal (tx_id, realm_id, at, op, actor, request_id, category, gold, moves, items, detail)
    select v.tx, v.realm, to_timestamp(v.at::double precision / 1000), v.op, v.actor, v.req, v.cat, v.gold, v.moves, v.items, v.detail
      from unnest($1::uuid[], $2::text[], $3::bigint[], $4::text[], $5::uuid[], $6::text[], $7::text[], $8::bigint[], $9::jsonb[], $10::jsonb[], $11::jsonb[])
        as v(tx, realm, at, op, actor, req, cat, gold, moves, items, detail)
    on conflict (tx_id) do nothing`,
  [list.map(e => e.tx), list.map(e => e.realm), list.map(e => e.at), list.map(e => e.op), list.map(e => e.actor), list.map(e => e.req), list.map(e => e.category),
    list.map(e => e.gold), list.map(e => dbJson(e.moves)), list.map(e => dbJson(packItems(e.items, e.actor))), list.map(e => dbJson(e.detail))]);
}

/* gold by holder in the database: every character of the realm (deleted ones too, until purged) and the saved ground row */
export async function heldGold(c: { query(q: string, v: unknown[]): Promise<{ rows: any[] }> }, realmId: string) {
  const chars = (await c.query(`select i.character_id::text as id, sum(i.qty)::bigint as g from game.items i join game.characters ch on ch.id = i.character_id
    where ch.realm_id = $1 and i.item_def = 'gold' group by i.character_id`, [realmId])).rows;
  const ground = (await c.query(`select coalesce(sum((it->>2)::bigint), 0)::bigint as g from game.world_state w, jsonb_array_elements(w.data->'rows') r, jsonb_array_elements(r->'it') it
    where w.realm_id = $1 and w.key = 'ground' and it->>1 = 'gold'`, [realmId])).rows[0];
  const out: Record<string, number> = {}; for (const r of chars) out[r.id] = Number(r.g); out[GROUND] = Number(ground ? ground.g : 0);
  /* UOR-4a: each player vendor's gold, as its saved row holds it (holder 'vendor:<id>', vendors.ts) */
  const vend = (await c.query(`select v->>'id' as id, (v->>'g')::bigint as g from game.world_state w, jsonb_array_elements(w.data->'v') v where w.realm_id = $1 and w.key = 'vendors'`, [realmId])).rows;
  for (const r of vend) if (Number(r.g)) out['vendor:' + r.id] = Number(r.g);
  /* SBX-4: the gold the realm's contracts row holds in escrow (rewards and what the bank keeps for characters: holder 'contracts') */
  const esc = (await c.query(`select coalesce(sum(case when jsonb_typeof(r->'g') = 'number' then (r->>'g')::numeric else 0 end), 0)::bigint as g from game.world_state w, jsonb_array_elements(case when jsonb_typeof(w.data->'r') = 'array' then w.data->'r' else '[]'::jsonb end) r
    where w.realm_id = $1 and w.key = 'contracts'`, [realmId])).rows[0];
  if (esc && Number(esc.g)) out['contracts'] = Number(esc.g);
  /* MP-08h-05: each house's upkeep purse, as its row holds it (holder 'house:<id>'; prepaid at the sign, spent by the weekly fee) */
  const purses = (await c.query(`select h.id::text as id, (h.upkeep->>'purse')::numeric::bigint as g from game.houses h
    where h.realm_id = $1 and jsonb_typeof(h.upkeep->'purse') = 'number'`, [realmId])).rows;
  for (const r of purses) if (Number(r.g)) out['house:' + r.id] = Number(r.g);
  return out;
}
export async function journalGold(c: { query(q: string, v: unknown[]): Promise<{ rows: any[] }> }, realmId: string) {
  const rows = (await c.query(`select m.key, sum(m.value::bigint)::bigint as g from game.econ_journal j, jsonb_each_text(j.moves) m where j.realm_id = $1 group by m.key`, [realmId])).rows;
  const out: Record<string, number> = {}; for (const r of rows) out[r.key] = Number(r.g); return out;
}
/* the journal's ground balance: what the last boot's row says the ground held (detail.restored), and every ground move since. The
   whole journal is only summed while no such row exists: at launch size (about 300 rows an hour played) that sum outgrows the
   120 s limit within weeks, and a boot that cannot make it does not start (PL-07-01). Rows older than the last boot's cannot
   commit after it: the epoch's claim waits for the old process's writes (assertOwner), and refuses later ones. */
async function groundBalance(c: { query(q: string, v: unknown[]): Promise<{ rows: any[] }> }, realmId: string): Promise<number> {
  const last = (await c.query(`select seq, (detail->>'restored')::bigint as g from game.econ_journal
    where realm_id = $1 and category = 'reconcile' and jsonb_typeof(detail->'restored') = 'number' order by seq desc limit 1`, [realmId])).rows[0];
  const since = (await c.query(`select coalesce(sum((moves->>'${GROUND}')::bigint), 0)::bigint as g from game.econ_journal where realm_id = $1 and seq > $2 and moves ? '${GROUND}'`,
    [realmId, last ? last.seq : 0])).rows[0];
  return (last ? Number(last.g) : 0) + Number(since.g);
}

/* At boot, after the ground is restored and audited and before anyone joins, under the realm's epoch:
   · a realm with no 'opening' row gets one: whatever each holder has that the journal does not explain yet (the gold that
     existed before the journal, once);
   · otherwise the ground is reconciled (its balance counted from the last boot's checkpoint row on, never the whole journal): world-owned remains not yet saved when the server stopped are lost by design
     (docs/server/MP_BACKLOG.md MP-02-02), and remains that decayed or were dropped on restore leave the ground, so the
     ground restored in memory (groundNow) is what the journal's ground balance is set to. Characters are never reconciled:
     their rows and their journal are written together, so a difference there is a defect that auditSupply reports. */
export async function openRealm(db: Db, ledger: Ledger, fence: Fence, groundNow: number): Promise<{ opened?: number; reconciled?: number }> {
  return tx(db, async c => {
    await c.query(`set local statement_timeout = '120s'`);   // a realm's first boot sums the whole journal; later ones only what came since the last (groundBalance)
    await assertOwner(c, fence);
    const realm = fence.realmId;
    const opened = (await c.query(`select 1 from game.econ_journal where realm_id = $1 and op = 'opening' limit 1`, [realm])).rowCount;
    if (!opened) {
      const book = await journalGold(c, realm), held = await heldGold(c, realm); held[GROUND] = groundNow;
      const moves: Record<string, number> = {}; let net = 0;
      for (const k of new Set([...Object.keys(held), ...Object.keys(book)])) { const d = (held[k] || 0) - (book[k] || 0); if (d) { moves[k] = d; net += d; } }
      const e = ledger.entry({ realm, op: 'opening', category: 'opening', gold: net, moves, detail: { holders: Object.keys(moves).length } });
      await insertEntries(c, [e]); ledger.stats.opened++;
      return { opened: net };
    }
    const was = await groundBalance(c, realm), d = groundNow - was;
    /* every boot leaves a row saying what the ground held ('checkpoint' when nothing differed: gold 0, no moves), so the next boot
       starts from it */
    const e = ledger.entry({ realm, op: d ? 'reconcile' : 'checkpoint', category: 'reconcile', gold: d, moves: d ? { [GROUND]: d } : {}, detail: { why: 'ground restored', journal: was, restored: groundNow } });
    await insertEntries(c, [e]); if (!d) return {};
    ledger.stats.reconciled++;
    return { reconciled: d };
  });
}

/* the audit: total supply by the journal against the gold that exists, and per holder. Read-only. The ground figure is the
   saved ground row; between world saves both it and the journal's ground rows trail memory together. */
export async function auditSupply(db: Db, realmId: string) {
  return tx(db, async c => {
    await c.query('set transaction isolation level repeatable read'); await c.query(`set local statement_timeout = '120s'`);
    /* sources and sinks apart, also within one category (a + and a − reconcile never net out of sight) */
    const totals = (await c.query(`select category, gold > 0 as up, sum(gold)::bigint as gold, count(*)::int as n from game.econ_journal where realm_id = $1 and category is not null group by category, gold > 0 order by category`, [realmId])).rows;
    const book = await journalGold(c, realmId), held = await heldGold(c, realmId);
    const supply = totals.reduce((s: number, r: any) => s + Number(r.gold), 0), exists = Object.values(held).reduce((s, v) => s + v, 0);
    const holders: { holder: string; journal: number; held: number }[] = [];
    for (const k of new Set([...Object.keys(book), ...Object.keys(held)])) if ((book[k] || 0) !== (held[k] || 0)) holders.push({ holder: k, journal: book[k] || 0, held: held[k] || 0 });
    const sources: Record<string, number> = {}, sinks: Record<string, number> = {};
    for (const r of totals) { const g = Number(r.gold); if (r.up) sources[r.category] = g; else if (g) sinks[r.category] = -g; }
    const n = (await c.query('select count(*)::int as n from game.econ_journal where realm_id = $1', [realmId])).rows[0].n;
    /* UOR-1a: bank notes. outstanding = written − cashed (the journal's note_write and note_cash); held = the notes that exist on
       characters and the saved ground. held is never above outstanding; below it is notes that left the world uncashed (a body
       that decayed with one, a deleted character): their gold simply stays out of the supply. */
    const written = -(sinks.note_write || 0), cashed = sources.note_cash || 0;
    const nh = (await c.query(`select coalesce(sum((i.props->>'value')::bigint), 0)::bigint as g from game.items i join game.characters ch on ch.id = i.character_id
      where ch.realm_id = $1 and i.item_def = 'bank_note'`, [realmId])).rows[0];
    const ng = (await c.query(`select coalesce(sum((it->3->>'value')::bigint), 0)::bigint as g from game.world_state w, jsonb_array_elements(w.data->'rows') r, jsonb_array_elements(r->'it') it
      where w.realm_id = $1 and w.key = 'ground' and it->>1 = 'bank_note'`, [realmId])).rows[0];
    const notes = { written, cashed, outstanding: written - cashed, held: Number(nh ? nh.g : 0) + Number(ng ? ng.g : 0) };
    return { realm: realmId, transactions: n, sources, sinks, supply, exists, drift: exists - supply, holdersOff: holders.slice(0, 50), holdersOffCount: holders.length, notes };
  });
}

/* MP-02-04: gold that leaves with characters deleted outright (an account deletion, a purge): one sink row each, in the
   caller's transaction, before the delete (their items cascade) */
export async function journalGone(c: { query(q: string, v: unknown[]): Promise<unknown> }, where: string, args: unknown[]) {
  await c.query(`insert into game.econ_journal (tx_id, realm_id, at, op, actor, category, gold, moves)
    select gen_random_uuid(), ch.realm_id, now(), 'purge', ch.id, 'purge', -g.gold, jsonb_build_object(ch.id::text, -g.gold)
      from game.characters ch join (select character_id, sum(qty)::bigint as gold from game.items where item_def = 'gold' group by character_id) g on g.character_id = ch.id
      where g.gold > 0 and (${where})`, args);
}

/* a character's retry keys of the last LEDGER.recentMs: those commands were saved (their rows commit with them) */
export async function recentRequests(db: Db, characterId: string): Promise<{ req: string; op: string; at: number }[]> {
  const r = await db.query(`select request_id, op, at from game.econ_journal where actor = $1 and request_id is not null and at > now() - ($2::double precision * interval '1 millisecond') order by at`,
    [characterId, LEDGER.recentMs]);
  return r.rows.map((x: any) => ({ req: x.request_id, op: x.op, at: (x.at as Date).getTime() }));
}
