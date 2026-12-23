/* MP-02-06 — the conservation invariants, read from the database (docs/server/CONSERVATION.md).
   Called when no server process writes (after a kill -9, before the restart; or after a clean stop), so each check is exact:
     1. place   every item id is in exactly one place: one game.items row, or one stack in the saved ground row, never both,
                never twice on the ground;
     1b. kept   an item an NPC took or dropped as itself (npc_take, npc_drop) still exists somewhere;
     2. gold    the money supply by the journal (start + recorded sources − recorded sinks) equals the gold that exists, in
                total and per holder (auditSupply, MP-02-04);
     3. acked   every command the server confirmed as saved ({k:'saved'}) and that changes items or gold has its journal row
                (ack-after-commit, MP-02-03: a confirmation never outlives a crash);
     4. once    no retry key is on two journal rows (a command sent again after a crash or a reconnect is applied once);
     5. goods   for each tracked item kind (what the bots buy and sell), what exists on characters and in piles and bodies
                equals the start plus purchases − sales − decay, by the journal (no item is created or lost by a move). */
import type pg = require('pg');
import { auditSupply } from '../../../server/src/world/ledger';

export interface Violation { check: 'place' | 'gold' | 'acked' | 'once' | 'goods' | 'alive'; detail: unknown }
export interface Snapshot { items: number; groundStacks: number; goods: Record<string, number>; supply: number; exists: number; journal: number }

type Q = { query(q: string, v?: unknown[]): Promise<{ rows: any[] }> };

/* every item id: game.items rows and the ground row's stacks (a pile 'p', a body 'b', a creature's corpse 'c') */
async function places(db: Q, realm: string) {
  const items = (await db.query(`select i.id::text as sid, i.item_def as def, i.qty::bigint as qty, i.character_id::text as owner from game.items i
    join game.characters ch on ch.id = i.character_id where ch.realm_id = $1`, [realm])).rows;
  const ground = (await db.query(`select r->>'id' as rid, r->>'k' as k, it->>0 as sid, it->>1 as def, (it->>2)::bigint as qty
    from game.world_state w, jsonb_array_elements(w.data->'rows') r, jsonb_array_elements(r->'it') it where w.realm_id = $1 and w.key = 'ground'`, [realm])).rows;
  /* MP-08h-04: what houses hold (lock downs, secure containers and their contents) is a place of its own, like a character's */
  const housed = (await db.query(`select hi.id::text as sid, hi.item_def as def, hi.qty::bigint as qty, ('house:' || hi.house_id::text) as owner from game.house_items hi
    join game.houses h on h.id = hi.house_id where h.realm_id = $1`, [realm])).rows;
  for (const x of housed) items.push(x);
  /* SBX-4 / #492: the goods a delivery brought for its poster wait in the realm's 'contracts' row (parcels) until collected: a place of
     their own, a holder ('contracts') like a character, so an id there and with a character at once is a duplicate */
  const parcels = (await db.query(`select it->>'s' as sid, it->>'d' as def, (it->>'n')::bigint as qty from game.world_state w, jsonb_array_elements(w.data->'r') r, jsonb_array_elements(case when r->>'k' = 'o' then r->'it' else '[]'::jsonb end) it
    where w.realm_id = $1 and w.key = 'contracts'`, [realm])).rows;
  for (const x of parcels) items.push({ sid: x.sid, def: x.def, qty: x.qty, owner: 'contracts' });
  /* what NPCs hold of people's things (docs/server/NPC_CUSTODY.md): a place of its own */
  const custody = (await db.query(`select it->>0 as sid, it->>1 as def, (it->>2)::bigint as qty, 'npc:' || h.key as owner from game.world_state w, jsonb_each(w.data->'holds') h, jsonb_array_elements(h.value) it
    where w.realm_id = $1 and w.key = 'npc_custody'`, [realm])).rows;
  for (const x of custody) items.push(x);
  return { items, ground };
}

/* what the journal says about the tracked kinds: + bought, + an NPC's body (MP-04-04d adventurers: its loot row is written with
   the ground row that first holds the body, so a body lost unsaved at a crash takes its row with it), − sold, − taken off such a body by
   an adventurer (scavenge: its supplies), − decayed from a
   pile or a body (or in transit). A creature's corpse is left out, as it is left out of what is held. */
async function journalGoods(db: Q, realm: string, defs: string[]): Promise<Record<string, number>> {
  const r = (await db.query(`select it->>'def' as def, sum(case when j.op in ('counter.buy', 'loot') then (it->>'qty')::bigint else -(it->>'qty')::bigint end)::bigint as n
    from game.econ_journal j, jsonb_array_elements(j.items) it
    where j.realm_id = $1 and it->>'def' = any($2::text[])
      and (j.op in ('counter.buy', 'counter.sell') or (j.op = 'loot' and j.detail ? 'npc') or
        (j.op = 'scavenge' and j.detail->>'remains' in (select l.detail->>'remains' from game.econ_journal l where l.realm_id = $1 and l.op = 'loot' and l.detail ? 'npc')) or (j.op = 'decay' and (j.detail->>'kind' in ('pile', 'body') or j.detail ? 'inTransit')))
    group by 1`, [realm, defs])).rows;
  const o: Record<string, number> = {}; for (const d of defs) o[d] = 0; for (const x of r) o[x.def] = Number(x.n); return o;
}

export async function snapshot(db: Q, realm: string, defs: string[]): Promise<Snapshot & { held: Record<string, number>; book: Record<string, number> }> {
  const { items, ground } = await places(db, realm);
  const held: Record<string, number> = {}; for (const d of defs) held[d] = 0;
  for (const x of items) if (x.def in held) held[x.def] += Number(x.qty);
  for (const x of ground) if (x.def in held && (x.k === 'p' || x.k === 'b')) held[x.def] += Number(x.qty);   // creature corpses are world-owned and may be lost by design at a crash
  const book = await journalGoods(db, realm, defs);
  const goods: Record<string, number> = {}; for (const d of defs) goods[d] = held[d] - book[d];   // constant through the run: the start
  const a = await auditSupply(db as any, realm);
  return { items: items.length, groundStacks: ground.length, goods, held, book, supply: a.supply, exists: a.exists, journal: a.transactions };
}

/* acked: retry keys the server confirmed as saved for a command that changed items or gold */
export async function check(db: Q, realm: string, o: { defs: string[]; goodsAtStart: Record<string, number>; acked: Iterable<string> }): Promise<{ violations: Violation[]; snap: Snapshot }> {
  const v: Violation[] = [];
  /* 1. place */
  const { items, ground } = await places(db, realm);
  const inItems = new Set<string>(); const seen = new Map<string, string>();
  for (const x of items) { if (inItems.has(x.sid)) v.push({ check: 'place', detail: { sid: x.sid, def: x.def, both: ['game.items', 'game.house_items', 'contracts parcel'] } }); inItems.add(x.sid); }   // MP-08h-04: never with a character and in a house
  for (const g of ground) {
    if (inItems.has(g.sid)) v.push({ check: 'place', detail: { sid: g.sid, def: g.def, both: ['game.items', g.rid] } });
    const was = seen.get(g.sid); if (was) v.push({ check: 'place', detail: { sid: g.sid, def: g.def, twiceOnGround: [was, g.rid] } }); else seen.set(g.sid, g.rid);
  }
  for (const x of [...items, ...ground]) if (!(Number(x.qty) > 0)) v.push({ check: 'place', detail: { sid: x.sid, def: x.def, qty: Number(x.qty) } });
  /* 1b. kept: what an NPC ever took or dropped as itself still exists, unless it decayed (goods the bots do not trade in) */
  const moved = (await db.query(`select distinct it->>'sid' as sid from game.econ_journal j, jsonb_array_elements(j.items) it where j.realm_id = $1 and j.op in ('npc_take', 'npc_drop')
    except select it->>'sid' from game.econ_journal j, jsonb_array_elements(j.items) it where j.realm_id = $1 and j.op = 'decay'`, [realm])).rows;
  const lostNpc = moved.filter(x => !inItems.has(x.sid) && !seen.has(x.sid)); if (lostNpc.length) v.push({ check: 'place', detail: { nowhere: lostNpc.length, of: moved.length, sample: lostNpc.slice(0, 10) } });
  /* 2. gold */
  const a = await auditSupply(db as any, realm);
  if (a.drift !== 0 || a.holdersOffCount !== 0) v.push({ check: 'gold', detail: { supply: a.supply, exists: a.exists, drift: a.drift, holdersOff: a.holdersOff } });
  /* 3. acked */
  const keys = [...o.acked];
  if (keys.length) {
    const have = new Set((await db.query(`select request_id from game.econ_journal where realm_id = $1 and request_id = any($2::text[])`, [realm, keys])).rows.map(r => r.request_id as string));
    const lost = keys.filter(k => !have.has(k)); if (lost.length) v.push({ check: 'acked', detail: { lost: lost.length, of: keys.length, sample: lost.slice(0, 10) } });
  }
  /* 4. once */
  const twice = (await db.query(`select request_id, count(*)::int as n from game.econ_journal where realm_id = $1 and request_id is not null group by 1 having count(*) > 1 limit 20`, [realm])).rows;
  if (twice.length) v.push({ check: 'once', detail: twice });
  /* 5. goods */
  const s = await snapshot(db, realm, o.defs);
  for (const d of o.defs) if (s.goods[d] !== o.goodsAtStart[d]) v.push({ check: 'goods', detail: { def: d, start: o.goodsAtStart[d], now: s.goods[d], held: s.held[d], journal: s.book[d] } });
  return { violations: v, snap: { items: s.items, groundStacks: s.groundStacks, goods: s.goods, supply: s.supply, exists: s.exists, journal: s.journal } };
}
