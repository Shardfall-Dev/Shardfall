/* PL-07-01 over the real database (migration 20261223050000): the journal's short items. What the server writes short, SQL reads back
   long through game.econ_log, row for row what was recorded; rows written before stay readable; and one item is traced through every
   hand it passed (game.econ_trace), so a duplicated and a lost item both show. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, type TestServer } from './helpers';
import { Ledger, insertEntries, type ItemMove, type NewEntry } from '../../server/src/world/ledger';

const REALM = 'anniabreen'; let srv: TestServer;
before(async () => { srv = await startServer(); }); after(async () => { await srv?.close(); });
const id = () => crypto.randomUUID();
const L = new Ledger(), put = async (...l: NewEntry[]) => { const e = l.map(x => L.entry(x)); await insertEntries(srv.db as any, e); return e; };
const trace = async (sid: string, since?: Date) => (await srv.db.query(since ? 'select * from game.econ_trace($1, $2)' : 'select * from game.econ_trace($1)', since ? [sid, since] : [sid])).rows;

test('stored short, read long: the view gives back exactly what was recorded, odd items and old rows too', async () => {
  const a = id(), items: ItemMove[] = [{ sid: id(), def: 'lockbox', qty: 1, from: a }, { def: 'ore', qty: 3, to: a }, { sid: id(), def: 'gold', qty: 400, from: 'bank', to: 'pack', into: id() },
    { sid: id(), def: 'spyglass', qty: 1, from: a, to: 'house:' + id() }, { def: 'odd|name', qty: 2, to: 'corpse:12' }, { sid: 'x~' + 'A'.repeat(22), def: 'gold', qty: -5 }, { def: 'gold', qty: 9007199254740991 },
    { sid: crypto.randomBytes(16).toString('base64url'), def: 'bone', qty: 1, to: '@' }];
  const [mine, ground] = await put({ realm: REALM, op: 'test.items', actor: a, items }, { realm: REALM, op: 'test.items', items: items.slice(0, 5) });
  const read = async (tx: string) => (await srv.db.query('select l.items, j.items as raw from game.econ_log l join game.econ_journal j using (tx_id) where l.tx_id = $1', [tx])).rows[0];
  const r = await read(mine.tx); assert.deepEqual(r.items, items); assert.equal(r.raw.filter((x: any) => typeof x === 'string').length, 6, 'the two odd ones keep the long form');
  assert.deepEqual((await read(ground.tx)).items, items.slice(0, 5), 'a row with no actor');
  /* 200 rows of random ids: what JavaScript wrote, SQL reads */
  const many: ItemMove[] = Array.from({ length: 200 }, () => ({ sid: id(), def: 'bone', qty: crypto.randomInt(1e6), from: a, to: 'house:' + id(), into: id() }));
  const [m] = await put({ realm: REALM, op: 'test.items', actor: a, items: many }); assert.deepEqual((await read(m.tx)).items, many);
  /* a row as every server before this one wrote it */
  const old = id(); await srv.db.query(`insert into game.econ_journal (tx_id, realm_id, at, op, actor, items) values ($1, $2, now(), 'test.old', $3, $4)`, [old, REALM, a, JSON.stringify(items)]);
  assert.deepEqual((await read(old)).items, items);
  assert.equal((await srv.db.query(`select count(*)::int as n from game.econ_log where op = 'opening' and items = '[]'::jsonb`)).rows[0].n, 1, 'a row with no items');
});

test('one item is traced through every hand: a duplicate shows two owners at once, a loss shows who had it last', async () => {
  const [a, b, c] = [id(), id(), id()], sword = id(), other = id();
  const old = id(); await srv.db.query(`insert into game.econ_journal (tx_id, realm_id, at, op, items) values ($1, $2, now() - interval '3 days', 'loot', $3)`, [old, REALM, JSON.stringify([{ sid: sword, def: 'katana', qty: 1, to: 'corpse:7' }])]);   // the long form of before
  await put({ realm: REALM, op: 'item.take', actor: a, items: [{ sid: sword, def: 'katana', qty: 1, from: 'corpse:7', to: a }, { sid: other, def: 'bone', qty: 1, from: 'corpse:7', to: a }] },
    { realm: REALM, op: 'item.drop', actor: a, items: [{ sid: other, def: 'bone', qty: 1, from: a }] },
    { realm: REALM, op: 'trade', actor: a, items: [{ sid: sword, def: 'katana', qty: 1, from: a, to: b }] },
    { realm: REALM, op: 'item.take', actor: c, items: [{ sid: sword, def: 'katana', qty: 1, from: 'pile:9', to: c }] },   // the duplicate: never left b
    { realm: REALM, op: 'counter.repair', actor: b, detail: { item: sword } });
  const t = await trace(sword);
  assert.deepEqual(t.map(r => r.op), ['loot', 'item.take', 'trade', 'item.take', 'counter.repair'], 'in order, old and short rows alike, and the detail that names it');
  const holds = new Set<string>(); for (const r of t) for (const i of r.items) if (i.sid === sword) { holds.delete(i.from); holds.add(i.to); }
  assert.deepEqual([...holds].sort(), [b, c].sort(), 'two hold it: the duplicate, and the row that made it');
  const lost = await trace(other); assert.equal(lost.at(-1).op, 'item.drop'); assert.equal(lost.at(-1).actor, a, 'who had it last');
  assert.equal((await trace(sword, new Date(Date.now() - 3600_000))).length, 4, 'from a time on'); assert.equal((await trace(id())).length, 0);
});

test('the journal stays append-only, and a Game Master\'s rows are found by their own index', async () => {
  await assert.rejects(srv.db.query(`update game.econ_journal set items = '[]'`), /append-only/);
  const c = await srv.db.connect();
  try { await c.query('begin'); await c.query('set local enable_seqscan = off');
    for (const q of [`select tx_id from game.econ_log where op like 'gm.%' order by seq desc limit 5`, `select tx_id from game.econ_journal where request_id = 'x' and op like 'gm.%' limit 1`]) assert.match(JSON.stringify((await c.query('explain ' + q)).rows), /econ_journal_gm_idx/);
    await c.query('rollback'); } finally { c.release(); }
});
